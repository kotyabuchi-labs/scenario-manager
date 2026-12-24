import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import { createFeedbackAction } from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

const TARGET =
  'action:src/components/blocks/FeedbackModal/actions.ts#createFeedbackAction';

const POST = {
  category: 'FEATURE',
  title: '検索の条件を保存したい',
  description: 'よく使う条件を、次に開いたときも使いたいです。',
} as const;

/** 作られていないことまで見るため、RLS を通さずに全件を読む。 */
const readPosts = async () => {
  const { data, error } = await createIntegrationAdminClient()
    .from('feedbacks')
    .select('*')
    .order('feedback_id');
  if (!isNil(error) || isNil(data))
    throw new Error('投稿の行を読み取れませんでした');
  return data;
};

/** 投稿の操作を実行し、増えた投稿を返す。途中で失敗しても消せるよう、増えた行は必ず記録する。 */
const post = async (
  { actors, journal }: NotificationIntegrationFixture,
  actor: 'anonymous' | 'creator-only',
  values: Record<string, string>,
) => {
  const before = new Set(
    (await readPosts()).map(({ feedback_id }) => feedback_id),
  );
  const own = async () => {
    const created = (await readPosts()).filter(
      ({ feedback_id }) => !before.has(feedback_id),
    );
    for (const { feedback_id: id, user_id: userId } of created) {
      const resource = { kind: 'feedbacks', id, userId } as const;
      await journal.reserve(resource);
      await journal.record(resource);
    }
    return created;
  };
  const formData = new FormData();
  for (const [name, value] of Object.entries(values))
    formData.append(name, value);
  let created: Awaited<ReturnType<typeof own>> = [];
  const result = await withIntegrationRequest(
    actors[actor],
    journal.ownerTag,
    () => createFeedbackAction(formData),
  ).finally(async () => {
    created = await own();
  });
  return { result, created };
};

describe.sequential('フィードバックの投稿Actionの利用者JWT境界', () => {
  test(
    '送った投稿は、新規の状態で、運営だけが使う項目が空のまま保存される',
    {
      meta: {
        ledger: {
          caseId: 'feedback-post-create',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          // 画面に無い項目を足して送っても、値は使われない
          const { result, created } = await post(fixture, 'creator-only', {
            ...POST,
            pageUrl: '/scenarios',
            browserInfo: 'Test Browser',
            status: 'DONE',
            priority: 'HIGH',
            admin_note: '自分で書いたメモ',
            merged_into_id: ulid(),
          });

          expect(created).toEqual([
            {
              feedback_id: expect.any(String),
              user_id: fixture.actors['creator-only'].identity.appUserId,
              ...POST,
              page_url: '/scenarios',
              browser_info: 'Test Browser',
              screenshot_url: null,
              status: 'NEW',
              priority: null,
              admin_note: null,
              merged_into_id: null,
              resolved_at: null,
              vote_count: 0,
              comment_count: 0,
              created_at: expect.any(String),
              updated_at: expect.any(String),
            },
          ]);
          expect(result).toEqual({
            success: true,
            data: { feedbackId: created[0]?.feedback_id },
          });
          expect(vi.mocked(revalidatePath).mock.calls).toEqual([
            ['/feedback', 'layout'],
          ]);
          completeIntegrationCheck(evidence, TARGET, 'persist');
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
      );
    },
  );

  test(
    'ログインしていない投稿を拒否し、投稿を作らない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-post-deny',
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
          const { result, created } = await post(fixture, 'anonymous', POST);

          expect(result).toEqual({
            success: false,
            error: { message: 'ログインが必要です' },
          });
          expect(created).toEqual([]);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
      );
    },
  );

  test(
    '種類・題名・詳細の正しくない投稿を理由別に拒否し、投稿を作らない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-post-invalid',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          for (const [change, message] of [
            [{ category: 'UNKNOWN' }, 'カテゴリを選択してください'],
            [{ title: '' }, 'タイトルを入力してください'],
            [
              { title: 'あ'.repeat(101) },
              'タイトルは100文字以内で入力してください',
            ],
            [{ description: '' }, '詳細を入力してください'],
            [
              { description: 'あ'.repeat(2001) },
              '詳細は2000文字以内で入力してください',
            ],
          ] as const) {
            const { result, created } = await post(fixture, 'creator-only', {
              ...POST,
              ...change,
            });
            expect(result).toEqual({ success: false, error: { message } });
            expect(created).toEqual([]);
          }
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
      );
    },
  );

  test(
    'DB を直接呼んでも、ほかの利用者の投稿や、運営だけが使う項目の入った投稿は作れない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-post-direct',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'creator-only' }],
        async (fixture, evidence) => {
          const { client, identity } = fixture.actors['creator-only'];
          const before = await readPosts();

          for (const change of [
            { user_id: fixture.actors.outsider.identity.appUserId },
            { status: 'DONE' },
            { priority: 'HIGH' },
            { admin_note: '自分で書いたメモ' },
            { merged_into_id: ulid() },
          ] as const) {
            const row = {
              feedback_id: ulid(),
              user_id: identity.appUserId,
              ...POST,
              ...change,
            };
            const resource = {
              kind: 'feedbacks',
              id: row.feedback_id,
              userId: row.user_id,
            } as const;
            await fixture.journal.reserve(resource);
            const { error } = await client.from('feedbacks').insert(row);
            // 誤って作れてしまったときも、後始末で消せるようにする
            if (isNil(error)) await fixture.journal.record(resource);
            expect(error?.code, Object.keys(change)[0]).toBe('42501');
          }

          expect(await readPosts()).toEqual(before);
          completeIntegrationCheck(evidence, TARGET, 'rls');
        },
      );
    },
  );
});
