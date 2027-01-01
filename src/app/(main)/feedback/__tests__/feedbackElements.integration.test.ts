import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { FIXTURE_ELEMENT } from '../../../../../e2e/fixtures/notification';

import {
  readElementsAsModerator,
  readOwnPosts,
} from '@/__tests__/helpers/feedbackPosts';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET = 'rpc:create_feedback';
const CREATOR = [{ role: 'operator', actor: 'creator-only' }] as const;
const PERMISSION_DENIED = '42501';
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const DUPLICATE_POST = 'PT409';

const feedbackIdOf = ({ feedback }: NotificationIntegrationFixture) => {
  if (isNil(feedback)) throw new Error('fixtureのフィードバックがありません');
  return feedback.feedbackId;
};

const post = (feedbackId: string) => ({
  p_feedback_id: feedbackId,
  p_category: 'BUG' as const,
  p_title: '申請のボタンが押せない',
  p_description: '押しても何も起きません。',
});

describe.sequential('要素の読み書きの利用者JWT境界', () => {
  for (const kind of [
    'anonymous',
    'creator-only',
    'outsider',
    'moderator',
  ] as const) {
    const isModerator = kind === 'moderator';
    test(
      `${kind}は、DBを直接呼んで要素の情報を${isModerator ? '読める' : '読めない'}`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-elements-read',
            variant: kind,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: kind }],
          async (fixture, evidence) => {
            const feedbackId = feedbackIdOf(fixture);
            const { client } = fixture.actors[kind];
            const direct = await client
              .from('feedback_elements')
              .select('*')
              .eq('feedback_id', feedbackId);
            // 投稿はだれでも読めるので、投稿からの埋め込みでも読めないことを確かめる
            const embedded = await client
              .from('feedbacks')
              .select('feedback_id, feedback_elements(selector)')
              .eq('feedback_id', feedbackId);

            if (isModerator) {
              expect(direct.data).toEqual([
                { feedback_id: feedbackId, ...FIXTURE_ELEMENT },
              ]);
              expect(embedded.data).toEqual([
                {
                  feedback_id: feedbackId,
                  feedback_elements: { selector: FIXTURE_ELEMENT.selector },
                },
              ]);
            } else if (kind === 'anonymous') {
              expect(direct.error?.code).toBe(PERMISSION_DENIED);
              expect(embedded.error?.code).toBe(PERMISSION_DENIED);
            } else {
              expect(direct.data).toEqual([]);
              expect(embedded.data).toEqual([
                { feedback_id: feedbackId, feedback_elements: null },
              ]);
            }
            completeIntegrationCheck(evidence, TARGET, 'rls');
          },
          { feedback: { element: true } },
        );
      },
    );
  }

  for (const kind of ['anonymous', 'outsider', 'moderator'] as const) {
    test(
      `${kind}は、DBを直接呼んでも他人の投稿に要素を付けられない`,
      {
        meta: {
          ledger: {
            caseId: 'feedback-elements-write-deny',
            variant: kind,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: kind }],
          async (fixture, evidence) => {
            const feedbackId = feedbackIdOf(fixture);
            const { client } = fixture.actors[kind];
            const inserted = await client
              .from('feedback_elements')
              .insert({ feedback_id: feedbackId, ...FIXTURE_ELEMENT });
            expect(inserted.error?.code).toBe(PERMISSION_DENIED);

            const viaRpc = await client.rpc('create_feedback', {
              ...post(feedbackId),
              p_element: FIXTURE_ELEMENT,
            });
            expect(viaRpc.error?.code).toBe(
              kind === 'anonymous' ? PERMISSION_DENIED : UNIQUE_VIOLATION,
            );
            expect(
              await readElementsAsModerator(fixture.actors, [feedbackId]),
            ).toEqual([]);
            completeIntegrationCheck(evidence, TARGET, 'rls');
          },
          { feedback: {} },
        );
      },
    );
  }

  test(
    '1つの投稿に2つ目の要素は付けられず、1つ目が残る',
    {
      meta: {
        ledger: {
          caseId: 'feedback-elements-one-per-post',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        CREATOR,
        async (fixture, evidence) => {
          const feedbackId = feedbackIdOf(fixture);
          const { error } = await fixture.actors['creator-only'].client
            .from('feedback_elements')
            .insert({
              feedback_id: feedbackId,
              ...FIXTURE_ELEMENT,
              selector: 'main > a',
            });
          expect(error?.code).toBe(UNIQUE_VIOLATION);
          expect(
            await readElementsAsModerator(fixture.actors, [feedbackId]),
          ).toEqual([{ feedback_id: feedbackId, ...FIXTURE_ELEMENT }]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
        { feedback: { element: true } },
      );
    },
  );

  test(
    '要素を保存できなければ投稿も残さず、保存できれば呼んだ本人の投稿になり、送り直しても増えない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-rpc',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        CREATOR,
        async (fixture, evidence) => {
          const operator = fixture.actors['creator-only'];
          const rejected = await operator.client.rpc('create_feedback', {
            ...post(ulid()),
            p_element: { ...FIXTURE_ELEMENT, label: 'あ'.repeat(81) },
          });
          expect(rejected.error?.code).toBe(CHECK_VIOLATION);
          expect(await readOwnPosts(operator)).toEqual([]);

          const feedbackId = ulid();
          const args = {
            ...post(feedbackId),
            p_page_url: 'https://example.com/scenarios',
            p_browser_info: 'テスト用のブラウザー | 390x844',
            p_app_version: '0123456789abcdef0123456789abcdef01234567',
            p_element: FIXTURE_ELEMENT,
          };
          const saved = await operator.client.rpc('create_feedback', args);
          expect(saved.error).toBeNull();
          // 応答が途切れて同じ投稿をもう一度送っても、投稿も要素も増えない
          const resent = await operator.client.rpc('create_feedback', args);
          expect(resent.error?.code).toBe(DUPLICATE_POST);
          expect(await readOwnPosts(operator)).toEqual([
            expect.objectContaining({
              feedback_id: feedbackId,
              category: 'BUG',
              title: '申請のボタンが押せない',
              description: '押しても何も起きません。',
              status: 'NEW',
              page_url: 'https://example.com/scenarios',
              browser_info: 'テスト用のブラウザー | 390x844',
              app_version: '0123456789abcdef0123456789abcdef01234567',
              screenshot_url: null,
            }),
          ]);
          expect(
            await readElementsAsModerator(fixture.actors, [feedbackId]),
          ).toEqual([{ feedback_id: feedbackId, ...FIXTURE_ELEMENT }]);
          completeIntegrationCheck(evidence, TARGET, 'atomicity');
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
      );
    },
  );

  test(
    'ログインしていない人は、RPCを直接呼んでも投稿できない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-rpc-deny',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        async (fixture, evidence) => {
          const feedbackId = ulid();
          const { client } = fixture.actors.anonymous;
          const { error } = await client.rpc(
            'create_feedback',
            post(feedbackId),
          );
          expect(error?.code).toBe(PERMISSION_DENIED);
          const { data } = await createIntegrationAdminClient()
            .from('feedbacks')
            .select('feedback_id')
            .eq('feedback_id', feedbackId);
          expect(data).toEqual([]);
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
      );
    },
  );

  test(
    '他人の投稿のスクリーンショットを、自分の投稿に付けられない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-rpc-shared-screenshot',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [
          { role: 'operator', actor: 'outsider' },
          { role: 'co-operator', actor: 'creator-only' },
        ],
        async (fixture, evidence) => {
          const screenshotUrl = `feedback-screenshots/${Date.now()}-${crypto.randomUUID()}.png`;
          const first = await fixture.actors['creator-only'].client.rpc(
            'create_feedback',
            { ...post(ulid()), p_screenshot_url: screenshotUrl },
          );
          expect(first.error).toBeNull();

          const operator = fixture.actors.outsider;
          const second = await operator.client.rpc('create_feedback', {
            ...post(ulid()),
            p_screenshot_url: screenshotUrl,
          });
          expect(second.error?.code).toBe(UNIQUE_VIOLATION);
          expect(await readOwnPosts(operator)).toEqual([]);
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
      );
    },
  );
});
