import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { createFeedbackAction } from '../actions';
import { toFeedbackFormData } from '../feedbackFormData';

import {
  readElementsAsModerator,
  readOwnPosts,
} from '@/__tests__/helpers/feedbackPosts';
import { imageFile } from '@/__tests__/helpers/imageFile';
import {
  failNextBucketOperation,
  storedObjects,
} from '@/__tests__/helpers/integrationBucket';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { FeedbackElement } from '../schema';

const TARGET =
  'action:src/components/blocks/FeedbackModal/actions.ts#createFeedbackAction';
const OPERATOR = [{ role: 'operator', actor: 'creator-only' }] as const;
const IMAGE_LIMIT = 500 * 1024;
const APP_VERSION = '0123456789abcdef0123456789abcdef01234567';

const ELEMENT = {
  label: '申請する',
  kind: 'BUTTON',
  selector: 'main > button:nth-of-type(2)',
  positionX: 120,
  positionY: -40,
  width: 160,
  height: 44,
  image: null,
} satisfies FeedbackElement;

type Fields = Record<string, string | File>;

/** 画面を通さずに送る値を作る。直接呼ばれたときの検査を確かめるため、画面の部品は使わない。 */
const formDataOf = (fields: Fields = {}) => {
  const formData = new FormData();
  const values: Fields = {
    category: 'BUG',
    title: '申請のボタンが押せない',
    description: '押しても何も起きません。',
    ...fields,
  };
  for (const [name, value] of Object.entries(values)) formData.set(name, value);
  return formData;
};

const elementOf = (
  override: Partial<FeedbackElement> = {},
): FeedbackElement => ({ ...ELEMENT, ...override });

const send = (
  { actors, journal }: NotificationIntegrationFixture,
  formData: FormData,
  element: FeedbackElement | null = null,
) =>
  withIntegrationRequest(actors['creator-only'], journal.ownerTag, () =>
    createFeedbackAction(formData, element),
  );

/** 投稿・要素・画像のどれも保存されていないことを確かめる。 */
const expectNothingSaved = async ({
  actors,
}: NotificationIntegrationFixture) => {
  expect(await readOwnPosts(actors['creator-only'])).toEqual([]);
  expect(storedObjects()).toEqual([]);
  expect(revalidatePath).not.toHaveBeenCalled();
};

/** 保存された投稿を1件だけ取り出す。 */
const savedPost = async ({ actors }: NotificationIntegrationFixture) => {
  const posts = await readOwnPosts(actors['creator-only']);
  expect(posts).toHaveLength(1);
  const [post] = posts;
  if (isNil(post)) throw new Error('投稿が保存されていません');
  return post;
};

/** ほかの利用者の投稿が増えていないことまで見るため、RLS を通さずに全件を読む。 */
const readAllPostIds = async () => {
  const { data, error } = await createIntegrationAdminClient()
    .from('feedbacks')
    .select('feedback_id')
    .order('feedback_id');
  if (!isNil(error) || isNil(data))
    throw new Error('投稿の行を読み取れませんでした');
  return data;
};

/** 続けて別の値を送れるよう、保存された投稿を本人のJWTで消す。 */
const removePost = async (
  { actors }: NotificationIntegrationFixture,
  feedbackId: string,
) => {
  const { error } = await actors['creator-only'].client
    .from('feedbacks')
    .delete()
    .eq('feedback_id', feedbackId);
  if (!isNil(error)) throw error;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.sequential('フィードバックの作成Actionの利用者JWT境界', () => {
  test(
    '要素を付けた投稿は、投稿・要素・画像のすべてが保存されるか、どれも保存されない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-all-or-nothing',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        OPERATOR,
        async (fixture, evidence) => {
          const screenshot = imageFile('image/png', 80);
          const elementImage = imageFile('image/webp', 90);
          const element = elementOf({ image: elementImage });

          // 1枚目（スクリーンショット）を置けない
          failNextBucketOperation('put');
          expect(
            await send(fixture, formDataOf({ screenshot }), element),
          ).toMatchObject({
            success: false,
          });
          await expectNothingSaved(fixture);

          // 2枚目（要素の画像）を置けない。先に置いた1枚目も残さない
          failNextBucketOperation('put', 1);
          expect(
            await send(fixture, formDataOf({ screenshot }), element),
          ).toMatchObject({
            success: false,
          });
          await expectNothingSaved(fixture);

          // 画像を2枚とも置いたあと、DB が投稿を拒む（NUL は text に保存できない）
          expect(
            await send(
              fixture,
              formDataOf({ screenshot, title: '題名\u0000' }),
              element,
            ),
          ).toMatchObject({ success: false });
          await expectNothingSaved(fixture);

          const result = await send(
            fixture,
            formDataOf({ screenshot }),
            element,
          );
          expect(result.success).toBe(true);
          const post = await savedPost(fixture);
          expect(result).toMatchObject({
            data: { feedbackId: post.feedback_id },
          });
          expect(post).toMatchObject({
            category: 'BUG',
            title: '申請のボタンが押せない',
            description: '押しても何も起きません。',
            status: 'NEW',
          });
          expect(
            await readElementsAsModerator(fixture.actors, [post.feedback_id]),
          ).toEqual([
            {
              feedback_id: post.feedback_id,
              label: '申請する',
              kind: 'BUTTON',
              selector: 'main > button:nth-of-type(2)',
              position_x: 120,
              position_y: -40,
              width: 160,
              height: 44,
              has_image: true,
            },
          ]);
          expect(storedObjects()).toEqual([
            {
              key: `feedback-elements/${post.feedback_id}`,
              body: new Uint8Array(await elementImage.arrayBuffer()),
              contentType: 'image/webp',
            },
            {
              key: post.screenshot_url,
              body: new Uint8Array(await screenshot.arrayBuffer()),
              contentType: 'image/png',
            },
          ]);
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
    '上限を超える文言かセレクタの要素を付けると受け付けず、上限ちょうどなら保存する',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-element-text-limits',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        OPERATOR,
        async (fixture, evidence) => {
          for (const override of [
            { label: 'あ'.repeat(81) },
            { selector: 'a'.repeat(1001) },
          ]) {
            expect(
              await send(fixture, formDataOf(), elementOf(override)),
            ).toMatchObject({
              success: false,
              error: { message: '選んだ要素の情報を送れません' },
            });
            await expectNothingSaved(fixture);
          }

          // 絵文字は JavaScript の長さでは2になるが、DB と同じく1文字と数える
          const longest = {
            label: '🎲'.repeat(80),
            selector: 'a'.repeat(1000),
          };
          expect(
            await send(fixture, formDataOf(), elementOf(longest)),
          ).toMatchObject({ success: true });
          const post = await savedPost(fixture);
          expect(
            await readElementsAsModerator(fixture.actors, [post.feedback_id]),
          ).toEqual([
            expect.objectContaining({ ...longest, has_image: false }),
          ]);
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
      );
    },
  );

  test(
    'PNG・JPEG・WebP の500KB以下でない画像を要素に付けると受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-element-image-limits',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        OPERATOR,
        async (fixture, evidence) => {
          for (const image of [
            imageFile('image/gif'),
            // 形式を偽って申告した画像
            imageFile('image/gif', 64, 'image/png'),
            imageFile('image/png', IMAGE_LIMIT + 1),
          ]) {
            expect(
              await send(fixture, formDataOf(), elementOf({ image })),
            ).toMatchObject({ success: false });
            await expectNothingSaved(fixture);
          }

          const accepted = ['image/png', 'image/jpeg', 'image/webp'] as const;
          for (const [index, type] of accepted.entries()) {
            expect(
              await send(
                fixture,
                formDataOf(),
                elementOf({ image: imageFile(type, IMAGE_LIMIT) }),
              ),
            ).toMatchObject({ success: true });
            const post = await savedPost(fixture);
            expect(storedObjects()).toContainEqual(
              expect.objectContaining({
                key: `feedback-elements/${post.feedback_id}`,
                contentType: type,
              }),
            );
            if (index < accepted.length - 1)
              await removePost(fixture, post.feedback_id);
          }
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
      );
    },
  );

  test(
    '画面を開いたあとに新しい版がデプロイされても、開いていた画面のコミットIDが残る',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-app-version',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        OPERATOR,
        async (fixture, evidence) => {
          vi.stubGlobal('window', {
            location: { href: 'https://example.com/scenarios' },
            innerWidth: 390,
            innerHeight: 844,
          });
          // 送る人の画面に埋め込まれた版で、送る値を組み立てる
          vi.stubEnv('NEXT_PUBLIC_APP_VERSION', APP_VERSION);
          const formData = toFeedbackFormData({
            category: 'BUG',
            title: '申請のボタンが押せない',
            description: '押しても何も起きません。',
          });
          vi.unstubAllGlobals();
          // 受け取るサーバーは、もう新しい版になっている
          vi.stubEnv('NEXT_PUBLIC_APP_VERSION', 'f'.repeat(40));

          expect(await send(fixture, formData)).toMatchObject({
            success: true,
          });
          expect((await savedPost(fixture)).app_version).toBe(APP_VERSION);
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
      );
    },
  );

  test(
    '40桁の16進数でない値を付けた投稿は、コミットIDの無い投稿として保存する',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-app-version-format',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        OPERATOR,
        async (fixture, evidence) => {
          for (const appVersion of [
            '',
            APP_VERSION.slice(1),
            `${APP_VERSION}0`,
            'g'.repeat(40),
            `${APP_VERSION}\n`,
          ]) {
            expect(
              await send(fixture, formDataOf({ appVersion })),
            ).toMatchObject({ success: true });
            const post = await savedPost(fixture);
            expect(post.app_version).toBeNull();
            await removePost(fixture, post.feedback_id);
          }
          expect(
            await send(fixture, formDataOf({ appVersion: APP_VERSION })),
          ).toMatchObject({ success: true });
          expect((await savedPost(fixture)).app_version).toBe(APP_VERSION);
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
      );
    },
  );

  test(
    'ログインしていない人の投稿を拒否し、何も保存しない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-deny',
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
          const result = await withIntegrationRequest(
            fixture.actors.anonymous,
            fixture.journal.ownerTag,
            () =>
              createFeedbackAction(
                formDataOf(),
                elementOf({ image: imageFile('image/png') }),
              ),
          );
          expect(result).toMatchObject({
            success: false,
            error: { message: 'ログインが必要です' },
          });
          await expectNothingSaved(fixture);
          completeIntegrationCheck(evidence, TARGET, 'authorization');
        },
      );
    },
  );

  test(
    '送った投稿は、新規の状態で、運営だけが使う項目が空のまま保存される',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-defaults',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        OPERATOR,
        async (fixture, evidence) => {
          // 画面に無い項目を足して送っても、値は使われない
          expect(
            await send(
              fixture,
              formDataOf({
                status: 'DONE',
                priority: 'HIGH',
                admin_note: '自分で書いたメモ',
                merged_into_id: ulid(),
              }),
            ),
          ).toMatchObject({ success: true });
          expect(await savedPost(fixture)).toMatchObject({
            user_id: fixture.actors['creator-only'].identity.appUserId,
            status: 'NEW',
            priority: null,
            admin_note: null,
            merged_into_id: null,
            resolved_at: null,
            vote_count: 0,
            comment_count: 0,
          });
          completeIntegrationCheck(evidence, TARGET, 'persist');
        },
      );
    },
  );

  test(
    '種類・題名・詳細の正しくない投稿を理由別に拒否し、投稿を作らない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-invalid',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        OPERATOR,
        async (fixture, evidence) => {
          for (const [fields, message] of [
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
            expect(await send(fixture, formDataOf(fields))).toEqual({
              success: false,
              error: { message },
            });
            await expectNothingSaved(fixture);
          }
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
          caseId: 'feedback-create-direct',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        OPERATOR,
        async ({ actors }, evidence) => {
          const { client, identity } = actors['creator-only'];
          const before = await readAllPostIds();

          for (const change of [
            { user_id: actors.outsider.identity.appUserId },
            { status: 'DONE' },
            { priority: 'HIGH' },
            { admin_note: '自分で書いたメモ' },
            { merged_into_id: ulid() },
          ] as const) {
            const { error } = await client.from('feedbacks').insert({
              feedback_id: ulid(),
              user_id: identity.appUserId,
              category: 'FEATURE',
              title: '検索の条件を保存したい',
              description: 'よく使う条件を、次に開いたときも使いたいです。',
              ...change,
            });
            expect(error?.code, Object.keys(change)[0]).toBe('42501');
          }

          expect(await readAllPostIds()).toEqual(before);
          completeIntegrationCheck(evidence, TARGET, 'rls');
        },
      );
    },
  );
});
