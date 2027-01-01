import { revalidatePath } from 'next/cache';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import {
  createReviewAction,
  deleteReviewAction,
  updateReviewAction,
} from '../actions';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  openDetail,
  scenarioIdOf,
} from '@/__tests__/helpers/scenarioDetailIntegration';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { ScenarioSeed } from '../../../../../../e2e/fixtures/scenarioSearch';

const ACTIONS = 'action:src/app/(main)/scenarios/[id]/actions.ts';
const CREATE = `${ACTIONS}#createReviewAction`;
const UPDATE = `${ACTIONS}#updateReviewAction`;
const DELETE = `${ACTIONS}#deleteReviewAction`;
const RPC = 'rpc:create_review';

const LOGIN_REQUIRED = {
  success: false,
  error: { reason: 'unauthenticated', message: 'ログインが必要です' },
};
const SAVED = { success: true, data: undefined };
const SAVE_FAILED = {
  success: false,
  error: {
    message: 'レビューを保存できませんでした',
  },
};
const DELETE_FAILED = {
  success: false,
  error: { message: 'レビューを削除できませんでした' },
};

/** CHECK 制約に反する値を、Postgres が拒否したときのコード */
const CHECK_VIOLATION = '23514';
const TOO_LONG = 'あ'.repeat(2001);
const LONGEST = 'あ'.repeat(2000);

/** 確定した参加者が、1つだけ投稿していない状態。 */
const SEEDS: [ScenarioSeed, ScenarioSeed] = [
  {
    name: '投稿済み',
    likedBy: ['confirmed-player'],
    reviews: [
      { user: 'confirmed-player', rating: 2, open_comment: '元の感想' },
      { user: 'keeper-only', rating: 5 },
    ],
  },
  {
    name: '未投稿',
    likedBy: ['confirmed-player'],
    reviews: [{ user: 'keeper-only', rating: 5 }],
  },
];

const KEEPER = {
  user: 'keeper-only',
  type: 'KEEPER',
  status: 'CONFIRMED',
} as const;
const PLAYER = {
  user: 'confirmed-player',
  type: 'PLAYER',
  status: 'CONFIRMED',
} as const;
const [POSTED_SEED, UNPOSTED_SEED] = SEEDS;
const COMPLETED = { session_phase: 'COMPLETED' } as const;

/** 確定した参加者から見た関わり方の違うセッションを、2つのシナリオに置いた状態。 */
const SESSION_SEEDS: ScenarioSeed[] = [
  {
    ...POSTED_SEED,
    sessions: [
      {
        ...COMPLETED,
        session_name: 'ほかのシナリオの卓',
        participants: [KEEPER, PLAYER],
      },
    ],
  },
  {
    ...UNPOSTED_SEED,
    sessions: [
      {
        ...COMPLETED,
        session_name: 'PLで遊んだ卓',
        participants: [KEEPER, PLAYER],
      },
      {
        ...COMPLETED,
        session_name: 'GMをした卓',
        participants: [{ ...PLAYER, type: 'KEEPER' }],
      },
      {
        ...COMPLETED,
        session_name: '観戦した卓',
        participants: [KEEPER, { ...PLAYER, type: 'SPECTATOR' }],
      },
      {
        ...COMPLETED,
        session_name: '申請のままの卓',
        participants: [KEEPER, { ...PLAYER, status: 'PENDING' }],
      },
      {
        ...COMPLETED,
        session_name: '参加していない卓',
        participants: [KEEPER],
      },
      {
        session_name: '進行中の卓',
        session_phase: 'IN_PROGRESS',
        participants: [KEEPER, PLAYER],
      },
    ],
  },
];

/** ほかの利用者の行が変わっていないことまで見るため、RLS を通さず全行を読む。 */
const readSaved = async (scenarioId: string) => {
  const admin = createIntegrationAdminClient();
  const reviews = await admin
    .from('user_reviews')
    .select('*')
    .eq('scenario_id', scenarioId)
    .order('user_review_id');
  const preferences = await admin
    .from('user_scenario_preferences')
    .select('user_id, is_like, is_played')
    .eq('scenario_id', scenarioId)
    .order('user_id');
  if (isNil(reviews.data) || isNil(preferences.data))
    throw new Error('保存した行を読み取れませんでした');
  return { reviews: reviews.data, preferences: preferences.data };
};

const openSeeds = async (
  fixture: ScenarioSearchIntegrationFixture,
  kind: keyof ScenarioSearchIntegrationFixture['actors'],
) => {
  const { actors, journal } = fixture;
  const playerId = actors['confirmed-player'].identity.appUserId;
  const posted = scenarioIdOf(fixture, '投稿済み');
  const own = (await readSaved(posted)).reviews.find(
    ({ user_id }) => user_id === playerId,
  );
  if (isNil(own)) throw new Error('投稿済みのレビューがありません');
  return {
    playerId,
    posted: { scenarioId: posted, userReviewId: own.user_review_id },
    unposted: scenarioIdOf(fixture, '未投稿'),
    run: <T>(action: () => Promise<T>) =>
      withIntegrationRequest(actors[kind], journal.ownerTag, action),
    client: actors[kind].client,
    /** Action が作る行を、fixture の cleanup で消せるよう記録する。 */
    recordReview: async (userReviewId: string, scenarioId: string) => {
      const resource = {
        kind: 'user_reviews',
        id: userReviewId,
        scenarioId,
        userId: playerId,
      } as const;
      await journal.reserve(resource);
      return () => journal.record(resource);
    },
  };
};

describe.sequential('シナリオのレビューを保存する Action と DB の結果', () => {
  test(
    '投稿したレビューが、選んだときだけプレイ済みと一緒に保存され、開き直すと平均評価とともに出る',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-post',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { playerId, unposted, run, recordReview } = await openSeeds(
            fixture,
            'confirmed-player',
          );
          const before = await readSaved(unposted);
          const open = () => openDetail(fixture, 'confirmed-player', '未投稿');
          expect(await open()).toMatchObject({
            hasOwnReview: false,
            isPlayed: false,
            scenario: { avgRating: 5 },
          });

          for (const isPlayedMarked of [false, true]) {
            const target = { scenarioId: unposted, userReviewId: ulid() };
            const record = await recordReview(target.userReviewId, unposted);
            expect(
              await run(() =>
                createReviewAction(
                  target,
                  {
                    rating: 2,
                    openComment: LONGEST,
                    spoilerComment: '1行目\n2行目',
                  },
                  isPlayedMarked,
                ),
              ),
            ).toEqual(SAVED);
            await record();

            const { reviews, preferences } = await readSaved(unposted);
            expect(reviews).toHaveLength(before.reviews.length + 1);
            expect(reviews).toContainEqual(
              expect.objectContaining({
                user_review_id: target.userReviewId,
                user_id: playerId,
                session_id: null,
                rating: 2,
                open_comment: LONGEST,
                spoiler_comment: '1行目\n2行目',
              }),
            );
            // お気に入りは変えない。
            expect(preferences).toEqual([
              { user_id: playerId, is_like: true, is_played: isPlayedMarked },
            ]);
            expect(revalidatePath).toHaveBeenCalledWith(
              `/scenarios/${unposted}`,
            );
            expect(revalidatePath).toHaveBeenCalledWith(
              '/(main)/users/[id]',
              'page',
            );

            const detail = await open();
            expect(detail).toMatchObject({
              hasOwnReview: true,
              isPlayed: isPlayedMarked,
              scenario: { avgRating: 3.5 },
              reviewPage: { totalCount: 2 },
            });
            expect(detail.reviewPage?.reviews[0]).toMatchObject({
              userReviewId: target.userReviewId,
              spoilerComment: '1行目\n2行目',
            });
            expect(await run(() => deleteReviewAction(target, false))).toEqual(
              SAVED,
            );
          }

          // どの項目も空のまま投稿できる。
          const empty = { scenarioId: unposted, userReviewId: ulid() };
          const record = await recordReview(empty.userReviewId, unposted);
          expect(
            await run(() =>
              createReviewAction(
                empty,
                { rating: null, openComment: '', spoilerComment: ' \n' },
                false,
              ),
            ),
          ).toEqual(SAVED);
          await record();
          const saved = await readSaved(unposted);
          expect(saved.reviews).toContainEqual(
            expect.objectContaining({
              user_review_id: empty.userReviewId,
              rating: null,
              open_comment: null,
              spoiler_comment: null,
            }),
          );
          // プレイ済みにせず投稿しても、付いているプレイ済みは外さない。
          expect(saved.preferences).toMatchObject([{ is_played: true }]);
          completeIntegrationCheck(evidence, CREATE, 'persist');
          completeIntegrationCheck(evidence, CREATE, 'authorization');
          completeIntegrationCheck(evidence, RPC, 'persist');
        },
      );
    },
  );

  test(
    '同じ ID の投稿を送り直しても1件のままで、送った内容になる。ほかの人の行の ID では、その行を変えない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-resend',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { playerId, unposted, run, recordReview } = await openSeeds(
            fixture,
            'confirmed-player',
          );
          const before = await readSaved(unposted);
          const [others] = before.reviews;
          if (isNil(others)) throw new Error('ほかの人のレビューがありません');
          expect(
            await run(() =>
              createReviewAction(
                { scenarioId: unposted, userReviewId: others.user_review_id },
                { rating: 1 },
                true,
              ),
            ),
          ).toEqual({
            success: false,
            error: {
              message: 'レビューを保存できませんでした',
              isIdTaken: true,
            },
          });
          expect(await readSaved(unposted)).toEqual(before);

          const target = { scenarioId: unposted, userReviewId: ulid() };
          const record = await recordReview(target.userReviewId, unposted);
          const send = (openComment: string, isPlayedMarked: boolean) =>
            run(() =>
              createReviewAction(
                target,
                { rating: 2, openComment },
                isPlayedMarked,
              ),
            );
          expect(await send('最初の感想', false)).toEqual(SAVED);
          await record();
          expect(await send('最初の感想', false)).toEqual(SAVED);
          expect(await send('直して送った感想', true)).toEqual(SAVED);
          const saved = await readSaved(unposted);
          expect(saved.reviews).toHaveLength(before.reviews.length + 1);
          expect(saved.reviews).toEqual(
            expect.arrayContaining([
              ...before.reviews,
              expect.objectContaining({
                user_review_id: target.userReviewId,
                user_id: playerId,
                open_comment: '直して送った感想',
              }),
            ]),
          );
          expect(saved.preferences).toEqual([
            { user_id: playerId, is_like: true, is_played: true },
          ]);

          // 削除の送り直しは、もう無くても成功になる。
          for (const isResend of [false, true]) {
            expect(
              await run(() => deleteReviewAction(target, isResend)),
            ).toEqual(SAVED);
          }
          expect((await readSaved(unposted)).reviews).toEqual(before.reviews);
          completeIntegrationCheck(evidence, CREATE, 'persist');
          completeIntegrationCheck(evidence, DELETE, 'persist');
        },
      );
    },
  );

  test(
    '投稿済みのシナリオへの投稿は、理由を返して拒否し、プレイ済みも付けない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-post-atomic',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { playerId, posted, run } = await openSeeds(
            fixture,
            'confirmed-player',
          );
          const before = await readSaved(posted.scenarioId);
          expect(before.preferences).toEqual([
            { user_id: playerId, is_like: true, is_played: false },
          ]);
          expect(
            await run(() =>
              createReviewAction(
                { ...posted, userReviewId: ulid() },
                { rating: 1 },
                true,
              ),
            ),
          ).toEqual({
            success: false,
            error: { message: 'このシナリオのレビューは投稿済みです' },
          });
          expect(await readSaved(posted.scenarioId)).toEqual(before);
          // 送った人の画面の一覧が古いので、読み直させる
          expect(revalidatePath).toHaveBeenCalledWith(
            `/scenarios/${posted.scenarioId}`,
          );
          completeIntegrationCheck(evidence, CREATE, 'atomicity');
          completeIntegrationCheck(evidence, RPC, 'atomicity');
        },
      );
    },
  );

  test(
    'レビューは、GM か PL として遊び終えた、そのシナリオのセッションにだけ結び付けられる',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-session-link',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SESSION_SEEDS,
        async (fixture, evidence) => {
          const { playerId, unposted, run, client, recordReview } =
            await openSeeds(fixture, 'confirmed-player');
          const sessionIdOf = (name: string) => {
            const sessionId = fixture.search.sessionIdByName.get(name);
            if (isNil(sessionId)) throw new Error(`${name}がありません`);
            return sessionId;
          };
          const before = await readSaved(unposted);
          const refused = [
            '観戦した卓',
            '申請のままの卓',
            '参加していない卓',
            '進行中の卓',
            'ほかのシナリオの卓',
          ].map(sessionIdOf);
          for (const sessionId of refused) {
            const target = { scenarioId: unposted, userReviewId: ulid() };
            expect(
              await run(() =>
                createReviewAction(
                  { ...target, sessionId },
                  { rating: 3 },
                  true,
                ),
              ),
            ).toEqual(SAVE_FAILED);
            const { error } = await client.rpc('create_review', {
              p_user_review_id: target.userReviewId,
              p_scenario_id: unposted,
              p_mark_played: true,
              p_session_id: sessionId,
            });
            expect(error?.code).toBe('42501');
          }
          expect(await readSaved(unposted)).toEqual(before);
          expect(revalidatePath).not.toHaveBeenCalled();

          for (const [name, role] of [
            ['PLで遊んだ卓', 'PL'],
            ['GMをした卓', 'GM'],
          ] as const) {
            const sessionId = sessionIdOf(name);
            const target = { scenarioId: unposted, userReviewId: ulid() };
            const record = await recordReview(target.userReviewId, unposted);
            expect(
              await run(() =>
                createReviewAction(
                  { ...target, sessionId },
                  { rating: 3 },
                  false,
                ),
              ),
            ).toEqual(SAVED);
            await record();
            expect(revalidatePath).toHaveBeenCalledWith(
              '/(main)/sessions/history/[id]',
              'page',
            );
            const { reviewPage } = await openDetail(
              fixture,
              'confirmed-player',
              '未投稿',
            );
            expect(
              reviewPage?.reviews.find(({ userId }) => userId === playerId),
            ).toMatchObject({ sessionId, role });

            // あとから、遊び終えていないセッションやほかのシナリオに付け替えられない。
            const saved = await readSaved(unposted);
            for (const values of [
              ...refused.map((session_id) => ({ session_id })),
              { scenario_id: scenarioIdOf(fixture, '投稿済み') },
            ]) {
              const { error } = await client
                .from('user_reviews')
                .update(values)
                .eq('user_review_id', target.userReviewId);
              expect(error?.code).toBe('42501');
            }
            expect(await readSaved(unposted)).toEqual(saved);
            expect(await run(() => deleteReviewAction(target, false))).toEqual(
              SAVED,
            );
          }
          completeIntegrationCheck(evidence, CREATE, 'authorization');
          completeIntegrationCheck(evidence, RPC, 'authorization');
        },
      );
    },
  );

  test(
    '自分のレビューの編集と削除を保存し、ほかのレビューは変えない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-edit-delete',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { playerId, posted, run } = await openSeeds(
            fixture,
            'confirmed-player',
          );
          const others = (await readSaved(posted.scenarioId)).reviews.filter(
            ({ user_id }) => user_id !== playerId,
          );
          const open = () =>
            openDetail(fixture, 'confirmed-player', '投稿済み');
          const ownReviews = async () =>
            (await open()).reviewPage?.reviews.filter(
              ({ userId }) => userId === playerId,
            );

          expect(
            await run(() =>
              updateReviewAction(posted, {
                rating: null,
                openComment: '直した感想',
                spoilerComment: '結末の感想',
              }),
            ),
          ).toEqual(SAVED);
          expect(await ownReviews()).toMatchObject([
            {
              userReviewId: posted.userReviewId,
              rating: null,
              openComment: '直した感想',
              spoilerComment: '結末の感想',
            },
          ]);

          expect(await run(() => deleteReviewAction(posted, false))).toEqual(
            SAVED,
          );
          expect(await ownReviews()).toEqual([]);
          expect(await open()).toMatchObject({ hasOwnReview: false });
          expect((await readSaved(posted.scenarioId)).reviews).toEqual(others);
          expect(revalidatePath).toHaveBeenCalledWith(
            `/scenarios/${posted.scenarioId}`,
          );
          expect(revalidatePath).toHaveBeenCalledWith(
            '/(main)/users/[id]',
            'page',
          );

          // もう無いレビューは、編集も削除もできない。
          expect(
            await run(() => updateReviewAction(posted, { rating: 5 })),
          ).toEqual(SAVE_FAILED);
          expect(await run(() => deleteReviewAction(posted, false))).toEqual(
            DELETE_FAILED,
          );
          for (const action of [UPDATE, DELETE]) {
            completeIntegrationCheck(evidence, action, 'persist');
            completeIntegrationCheck(evidence, action, 'authorization');
          }
        },
      );
    },
  );

  test(
    '範囲外の評価と2001文字の感想は、Action も DB も受け付けない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-save-validation',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        SEEDS,
        async (fixture, evidence) => {
          const { posted, unposted, run, client } = await openSeeds(
            fixture,
            'confirmed-player',
          );
          const before = {
            posted: await readSaved(posted.scenarioId),
            unposted: await readSaved(unposted),
          };
          for (const [input, message] of [
            [{ rating: 0 }, '評価は1以上で入力してください'],
            [{ rating: 6 }, '評価は5以下で入力してください'],
            [
              { openComment: TOO_LONG },
              '公開コメントは2000文字以内で入力してください',
            ],
            [
              { spoilerComment: TOO_LONG },
              'ネタバレコメントは2000文字以内で入力してください',
            ],
          ] as const) {
            const rejected = { success: false, error: { message } };
            expect(
              await run(() =>
                createReviewAction(
                  { scenarioId: unposted, userReviewId: ulid() },
                  input,
                  true,
                ),
              ),
            ).toEqual(rejected);
            expect(await run(() => updateReviewAction(posted, input))).toEqual(
              rejected,
            );
          }
          for (const values of [
            { p_open_comment: TOO_LONG },
            { p_spoiler_comment: TOO_LONG },
          ]) {
            const { error } = await client.rpc('create_review', {
              p_user_review_id: ulid(),
              p_scenario_id: unposted,
              p_mark_played: true,
              ...values,
            });
            expect(error?.code).toBe(CHECK_VIOLATION);
          }
          for (const writer of [client, createIntegrationAdminClient()])
            for (const values of [
              { open_comment: TOO_LONG },
              { spoiler_comment: TOO_LONG },
            ]) {
              const { error } = await writer
                .from('user_reviews')
                .update(values)
                .eq('user_review_id', posted.userReviewId);
              expect(error?.code).toBe(CHECK_VIOLATION);
            }
          expect(await readSaved(posted.scenarioId)).toEqual(before.posted);
          expect(await readSaved(unposted)).toEqual(before.unposted);
          expect(revalidatePath).not.toHaveBeenCalled();
          completeIntegrationCheck(evidence, CREATE, 'validation');
          completeIntegrationCheck(evidence, UPDATE, 'validation');
        },
      );
    },
  );

  test(
    '未ログインの投稿・編集・削除を拒否し、何も変えない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-save-guest',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        SEEDS,
        async (fixture, evidence) => {
          const { posted, unposted, run, client } = await openSeeds(
            fixture,
            'anonymous',
          );
          const before = {
            posted: await readSaved(posted.scenarioId),
            unposted: await readSaved(unposted),
          };
          for (const action of [
            () =>
              createReviewAction(
                { scenarioId: unposted, userReviewId: ulid() },
                { rating: 3 },
                true,
              ),
            () => updateReviewAction(posted, { rating: 3 }),
            () => deleteReviewAction(posted, false),
          ])
            expect(await run(action)).toEqual(LOGIN_REQUIRED);
          const { error } = await client.rpc('create_review', {
            p_user_review_id: ulid(),
            p_scenario_id: unposted,
            p_mark_played: true,
          });
          expect(error?.code).toBe('42501');

          expect(await readSaved(posted.scenarioId)).toEqual(before.posted);
          expect(await readSaved(unposted)).toEqual(before.unposted);
          expect(revalidatePath).not.toHaveBeenCalled();
          for (const target of [CREATE, UPDATE, DELETE, RPC])
            completeIntegrationCheck(evidence, target, 'authorization');
        },
      );
    },
  );

  test(
    'ほかの利用者のレビューは編集も削除もできず、投稿は呼んだ本人のものになる',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-save-others',
          variant: 'outsider',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'outsider' }],
        SEEDS,
        async (fixture, evidence) => {
          const { posted, run } = await openSeeds(fixture, 'outsider');
          const before = await readSaved(posted.scenarioId);
          expect(
            await run(() => updateReviewAction(posted, { rating: 1 })),
          ).toEqual(SAVE_FAILED);
          expect(await run(() => deleteReviewAction(posted, false))).toEqual(
            DELETE_FAILED,
          );
          expect(await readSaved(posted.scenarioId)).toEqual(before);
          // 送った人の画面の一覧が古いので、読み直させる
          expect(revalidatePath).toHaveBeenCalledWith(
            `/scenarios/${posted.scenarioId}`,
          );

          const outsiderId = fixture.actors.outsider.identity.appUserId;
          const resource = {
            kind: 'user_reviews',
            id: ulid(),
            scenarioId: posted.scenarioId,
            userId: outsiderId,
          } as const;
          await fixture.journal.reserve(resource);
          expect(
            await run(() =>
              createReviewAction(
                { ...posted, userReviewId: resource.id },
                { rating: 3 },
                false,
              ),
            ),
          ).toEqual(SAVED);
          await fixture.journal.record(resource);
          const after = await readSaved(posted.scenarioId);
          expect(after.reviews).toHaveLength(before.reviews.length + 1);
          expect(after.reviews).toEqual(
            expect.arrayContaining([
              ...before.reviews,
              expect.objectContaining({
                user_review_id: resource.id,
                user_id: outsiderId,
              }),
            ]),
          );
          for (const target of [UPDATE, DELETE, RPC])
            completeIntegrationCheck(evidence, target, 'rls');
        },
      );
    },
  );
});
