import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { createFeedbackAction } from '../actions';
import { toFeedbackFormData } from '../feedbackFormData';

import {
  readElementsAsModerator,
  readOwnPosts,
  uniquePostText,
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
import { getTokyoDate } from '@/lib/sessionSchedule';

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

/** DB を直接呼んで作る投稿の中身 */
const POST = {
  category: 'FEATURE',
  title: '検索の条件を保存したい',
  description: 'よく使う条件を、次に開いたときも使いたいです。',
} as const;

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
  author: 'creator-only' | 'moderator' = 'creator-only',
  feedbackId = ulid(),
) =>
  withIntegrationRequest(actors[author], journal.ownerTag, () =>
    createFeedbackAction(formData, element, feedbackId),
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
const readAllPosts = async () => {
  const { data, error } = await createIntegrationAdminClient()
    .from('feedbacks')
    .select('feedback_id, user_id')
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

          const feedbackId = ulid();
          const sendAs = (author: 'creator-only' | 'moderator') =>
            send(
              fixture,
              formDataOf({ screenshot }),
              element,
              author,
              feedbackId,
            );
          expect((await sendAs('creator-only')).success).toBe(true);
          const images = storedObjects();
          // 応答が途切れて同じ ID で送り直しても、似た投稿として断られず、投稿も画像も増えない
          expect((await sendAs('creator-only')).success).toBe(true);
          // ほかの利用者の投稿と ID が重なったら、その投稿の画像を上書きせず、振り直せるように知らせる
          expect(await sendAs('moderator')).toMatchObject({
            success: false,
            error: { isIdTaken: true },
          });
          expect(storedObjects()).toEqual(images);
          const post = await savedPost(fixture);
          expect(post.feedback_id).toBe(feedbackId);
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
                ulid(),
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
          const before = await readAllPosts();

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
              ...POST,
              ...change,
            });
            expect(error?.code, Object.keys(change)[0]).toBe('42501');
          }

          expect(await readAllPosts()).toEqual(before);
          completeIntegrationCheck(evidence, TARGET, 'rls');
        },
      );
    },
  );

  test(
    'DB を直接呼んでも同時に送っても、日本時間の同じ日に作れる投稿は10件までで、運営は上限にかからない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-limit',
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
          const admin = createIntegrationAdminClient();
          const { 'creator-only': creator, moderator } = fixture.actors;
          const buildPost = (userId: string) => ({
            feedback_id: ulid(),
            user_id: userId,
            category: 'FEATURE' as const,
            ...uniquePostText(),
          });
          const insert = ({ client, identity }: typeof creator, count = 1) =>
            client
              .from('feedbacks')
              .insert(
                Array.from({ length: count }, () =>
                  buildPost(identity.appUserId),
                ),
              );
          const countOf = async ({ identity }: typeof creator) =>
            (await readAllPosts()).filter(
              ({ user_id }) => user_id === identity.appUserId,
            ).length;
          const today = Date.parse(`${getTokyoDate()}T00:00:00+09:00`);
          const seed = async (count: number, createdAt: number) => {
            const { error } = await admin.from('feedbacks').insert(
              Array.from({ length: count }, () => ({
                ...buildPost(creator.identity.appUserId),
                created_at: new Date(createdAt).toISOString(),
              })),
            );
            expect(error).toBeNull();
          };

          try {
            // 前の日の10件は数えず、0時ちょうどの投稿は数える
            await seed(10, today - 1);
            await seed(8, today);

            const bulk = await insert(creator, 3);
            expect(bulk.error?.code).toBe('PT429');
            expect(await countOf(creator)).toBe(18);

            const together = await Promise.all(
              Array.from({ length: 5 }, () => insert(creator)),
            );
            expect(
              together.map(({ error }) => error?.code ?? 'saved').toSorted(),
            ).toEqual(['PT429', 'PT429', 'PT429', 'saved', 'saved']);
            expect(await countOf(creator)).toBe(20);

            expect((await insert(moderator, 11)).error).toBeNull();
            expect(await countOf(moderator)).toBe(11);
          } finally {
            const { error } = await admin
              .from('feedbacks')
              .delete()
              .in('user_id', [
                creator.identity.appUserId,
                moderator.identity.appUserId,
              ]);
            expect(error).toBeNull();
          }
          completeIntegrationCheck(evidence, TARGET, 'rls');
        },
      );
    },
  );

  test(
    '24時間以内の直前の自分の投稿と、題名と詳細が75%以上一致する投稿は受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'feedback-create-duplicate',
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
          const admin = createIntegrationAdminClient();
          const {
            'creator-only': creator,
            moderator,
            outsider,
          } = fixture.actors;
          const authors = [creator, moderator, outsider].map(
            ({ identity }) => identity.appUserId,
          );
          const clear = async () => {
            const { error } = await admin
              .from('feedbacks')
              .delete()
              .in('user_id', authors);
            expect(error).toBeNull();
          };
          /** 作った時刻と投稿者を決めて、検査を通さずに投稿を置く。 */
          const seed = async (
            { identity }: typeof creator,
            post: { title: string; description: string },
            hoursAgo: number,
          ) => {
            const { error } = await admin.from('feedbacks').insert({
              feedback_id: ulid(),
              user_id: identity.appUserId,
              category: 'FEATURE',
              ...post,
              created_at: new Date(
                Date.now() - hoursAgo * 60 * 60 * 1000,
              ).toISOString(),
            });
            expect(error).toBeNull();
          };
          const insert = (
            { client, identity }: typeof creator,
            post: { title: string; description: string },
          ) =>
            client.from('feedbacks').insert({
              feedback_id: ulid(),
              user_id: identity.appUserId,
              category: 'FEATURE',
              ...post,
            });
          const first = {
            title: '検索の条件を保存したい',
            description: 'よく使う条件を、次に開いたときも使いたいです。',
          };
          const similar = {
            title: '【要望】検索の条件を保存したい！',
            description: 'よく使う 条件を 次に開いた時も使いたいです',
          };
          const different = {
            title: '検索の結果を並べ替えたい',
            description: '新しい順のほかに、プレイ時間の短い順でも見たいです。',
          };
          /** 直前の投稿として、その人のいちばん新しい投稿を返す */
          const rejectedBy = async (author: typeof creator) => {
            const { data } = await admin
              .from('feedbacks')
              .select('feedback_id, title')
              .eq('user_id', author.identity.appUserId)
              .order('created_at', { ascending: false })
              .limit(1)
              .single();
            return {
              success: false,
              error: {
                message: '直前の投稿とほぼ同じ内容です。',
                previousPost: {
                  feedbackId: data?.feedback_id,
                  title: data?.title,
                },
              },
            };
          };
          const accepted = { success: true };

          try {
            // 少し変えた文面は、種類を変えても受け付けない。画像も残さない
            expect(await send(fixture, formDataOf(first))).toMatchObject(
              accepted,
            );
            expect(
              await send(
                fixture,
                formDataOf({
                  ...similar,
                  category: 'OTHER',
                  screenshot: imageFile('image/png'),
                }),
              ),
            ).toEqual(await rejectedBy(creator));
            expect(storedObjects()).toEqual([]);
            expect((await insert(creator, similar)).error?.code).toBe('PT409');
            expect(await readOwnPosts(creator)).toHaveLength(1);

            // 別の要望は受け付け、直前でなくなった投稿とは比べない
            expect(await send(fixture, formDataOf(different))).toMatchObject(
              accepted,
            );
            expect(await send(fixture, formDataOf(first))).toMatchObject(
              accepted,
            );
            expect(await readOwnPosts(creator)).toHaveLength(3);
            await clear();

            // ほかの利用者の投稿とは比べない。運営も自分の直前の投稿とは比べる
            await seed(outsider, first, 0);
            expect(
              await send(fixture, formDataOf(first), null, 'moderator'),
            ).toMatchObject(accepted);
            expect(
              await send(fixture, formDataOf(similar), null, 'moderator'),
            ).toEqual(await rejectedBy(moderator));
            expect(await readOwnPosts(moderator)).toHaveLength(1);
            await clear();

            // 24時間の前と後
            await seed(creator, first, 23.9);
            expect(await send(fixture, formDataOf(first))).toEqual(
              await rejectedBy(creator),
            );
            await clear();
            await seed(creator, first, 24.1);
            expect(await send(fixture, formDataOf(first))).toMatchObject(
              accepted,
            );
            await clear();

            const together = await Promise.all([
              insert(creator, first),
              insert(creator, first),
            ]);
            expect(
              together.map(({ error }) => error?.code ?? 'saved').toSorted(),
            ).toEqual(['PT409', 'saved']);
            expect(await readOwnPosts(creator)).toHaveLength(1);
            await clear();

            // まとめて送っても、ID の順によらず、1つ前に送った投稿と比べる
            const [firstId, similarId, differentId] = [
              ulid(1),
              ulid(2),
              ulid(3),
            ];
            const batch = await creator.client.from('feedbacks').insert(
              [
                { feedback_id: differentId, ...different },
                { feedback_id: firstId, ...first },
                { feedback_id: similarId, ...similar },
              ].map((post) => ({
                ...post,
                user_id: creator.identity.appUserId,
                category: 'FEATURE' as const,
              })),
            );
            expect(batch.error?.code).toBe('PT409');
            expect(await readOwnPosts(creator)).toEqual([]);

            // 記号だけの文でも、同じ文なら止め、違う文なら通す
            const symbols = { title: '！！', description: '……' };
            expect((await insert(creator, symbols)).error).toBeNull();
            expect((await insert(creator, symbols)).error?.code).toBe('PT409');
            expect(
              (await insert(creator, { title: '？？', description: '〜〜' }))
                .error,
            ).toBeNull();
          } finally {
            await clear();
          }
          completeIntegrationCheck(evidence, TARGET, 'rls');
          completeIntegrationCheck(evidence, TARGET, 'validation');
        },
      );
    },
  );
});
