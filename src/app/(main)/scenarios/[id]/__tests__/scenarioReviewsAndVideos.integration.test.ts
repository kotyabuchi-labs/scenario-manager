import { NextRequest } from 'next/server';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test } from 'vitest';

import { createReview, deleteReview, updateReview } from '../adapter';
import { REVIEW_SORT_OPTIONS } from '../interface';
import { buildReviewsUrl } from '../reviewQueries';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withScenarioSearchIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import {
  KEEPER,
  openDetail,
  scenarioIdOf,
} from '@/__tests__/helpers/scenarioDetailIntegration';
import { GET as getReviews } from '@/app/api/scenarios/[id]/reviews/route';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type {
  RelatedSessionSeed,
  ScenarioSeed,
} from '../../../../../../e2e/fixtures/scenarioSearch';
import type { ReviewCursor, ReviewPage, ReviewSortOption } from '../interface';

/** どちらの表も、画面からの書き込みはまだ無い。表の決まりを、読む画面の契約に結ぶ */
const PAGE = 'page:src/app/(main)/scenarios/(browse)/[id]/page.tsx';
/** 並び替えと「もっと見る」で、レビューの続きを読む入口 */
const REVIEWS_ROUTE = 'route:src/app/api/scenarios/[id]/reviews/route.ts';
const REVIEWS_API = 'api:src/app/api/scenarios/[id]/reviews/route.ts#GET';
/** 詳細に並ぶ動画の上限 */
const VIDEO_LIMIT = 20;

/** CHECK 制約に反する値と、整数として読めない値を、Postgres が拒否したときのコード */
const CHECK_VIOLATION = '23514';
const INVALID_INTEGER = '22P02';

const minute = (value: number) =>
  `2026-06-01T00:${String(value).padStart(2, '0')}:00`;

/** 2件のシナリオに、レビューと動画がある状態。 */
const SEEDS: ScenarioSeed[] = [
  {
    name: '一つ目',
    sessions: [
      {
        session_name: '遊んだ卓',
        participants: [KEEPER],
        videos: [{ user: 'keeper-only' }, { user: 'confirmed-player' }],
      },
      {
        session_name: 'もう1つの卓',
        participants: [KEEPER],
        videos: [{ user: 'keeper-only' }],
      },
    ],
    reviews: [
      { user: 'confirmed-player', rating: 4, open_comment: '元の感想' },
      { user: 'keeper-only', rating: 5 },
    ],
  },
  {
    name: '二つ目',
    sessions: [
      {
        session_name: 'ほかのシナリオの卓',
        participants: [KEEPER],
        videos: [{ user: 'keeper-only' }],
      },
    ],
    reviews: [{ user: 'confirmed-player', rating: 2 }],
  },
];

const FOLLOWERS_ONLY = { visibility: 'FOLLOWERS_ONLY' } as const;
const KEEPER_VIDEO = { videos: [{ user: 'keeper-only' }] } as const;

/** 公開範囲と参加者の違うセッションに、動画が1件ずつある状態。 */
const VIDEO_SESSIONS = [
  { session_name: '公開', participants: [KEEPER], ...KEEPER_VIDEO },
  {
    session_name: '限定で参加が確定',
    participants: [
      KEEPER,
      { user: 'confirmed-player', type: 'PLAYER', status: 'CONFIRMED' },
      { user: 'outsider', type: 'PLAYER', status: 'WITHDRAWN' },
    ],
    ...FOLLOWERS_ONLY,
    ...KEEPER_VIDEO,
  },
  {
    session_name: '限定で参加者なし',
    participants: [],
    ...FOLLOWERS_ONLY,
    ...KEEPER_VIDEO,
  },
] as const satisfies readonly RelatedSessionSeed[];
const READABLE_VIDEO_SESSIONS = {
  anonymous: ['公開'],
  'creator-only': ['公開', '限定で参加が確定', '限定で参加者なし'],
  'keeper-only': ['公開', '限定で参加が確定'],
  'confirmed-player': ['公開', '限定で参加が確定'],
  outsider: ['公開'],
} as const;

const scenarioIds = ({ search }: ScenarioSearchIntegrationFixture) => {
  const [first, second] = [...search.nameById.keys()];
  if (isNil(first) || isNil(second)) throw new Error('シナリオが2件ありません');
  return { first, second };
};

/** ほかの行が変わっていないことまで見るため、RLS を通さずシナリオ単位で全行を読む。 */
const readReviews = async (scenarioId: string) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('user_reviews')
    .select('*')
    .eq('scenario_id', scenarioId)
    .order('user_review_id');
  if (!isNil(error) || isNil(data))
    throw new Error('レビューを読み取れませんでした');
  return data;
};
const readVideos = async (scenarioId: string) => {
  const { data, error } = await createIntegrationAdminClient()
    .from('video_links')
    .select('*')
    .eq('scenario_id', scenarioId)
    .order('video_link_id');
  if (!isNil(error) || isNil(data))
    throw new Error('動画を読み取れませんでした');
  return data;
};

describe.sequential('シナリオのレビューとプレイ動画の DB の結果', () => {
  test(
    'レビューは、そのシナリオの分だけが投稿の新しい順に、紐づいたセッションでの役割と並ぶ',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-read',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          {
            name: '一つ目',
            sessions: [{ session_name: '卓', participants: [KEEPER] }],
            // 投稿の新しい順は、作った順とも評価の順とも違う。
            reviews: [
              {
                user: 'keeper-only',
                session: '卓',
                rating: 3,
                created_at: minute(2),
              },
              { user: 'outsider', rating: 5, created_at: minute(1) },
              {
                user: 'confirmed-player',
                session: '卓',
                rating: 4,
                created_at: minute(4),
              },
              { user: 'creator-only', session: '卓', created_at: minute(3) },
            ],
          },
          { name: '二つ目', reviews: [{ user: 'outsider', rating: 1 }] },
        ],
        async (fixture, evidence) => {
          const { reviewPage } = await openDetail(
            fixture,
            'anonymous',
            '一つ目',
          );
          const idOf = (
            kind:
              | 'creator-only'
              | 'keeper-only'
              | 'confirmed-player'
              | 'outsider',
          ) => fixture.actors[kind].identity.appUserId;

          expect(reviewPage?.totalCount).toBe(4);
          expect(
            reviewPage?.reviews.map(({ userId, role, rating }) => ({
              userId,
              role,
              rating,
            })),
          ).toEqual([
            { userId: idOf('confirmed-player'), role: 'PL', rating: 4 },
            { userId: idOf('creator-only'), role: 'PL', rating: null },
            { userId: idOf('keeper-only'), role: 'GM', rating: 3 },
            { userId: idOf('outsider'), role: null, rating: 5 },
          ]);
          completeIntegrationCheck(evidence, PAGE, 'response');
        },
      );
    },
  );

  test(
    'レビューは評価の順でも並び、どのレビューの続きから読んでも、重なりも抜けもなく残りが並ぶ',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-sort',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          {
            name: '評価が並ぶ',
            reviews: [
              { user: 'keeper-only', rating: 3, created_at: minute(1) },
              { user: 'outsider', created_at: minute(4) },
              { user: 'confirmed-player', rating: 5, created_at: minute(2) },
              { user: 'creator-only', rating: 3, created_at: minute(3) },
            ],
          },
          {
            name: '投稿の日時まで同じ',
            reviews: [
              { user: 'keeper-only', rating: 4, created_at: minute(1) },
              { user: 'outsider', created_at: minute(1) },
              { user: 'confirmed-player', rating: 4, created_at: minute(1) },
              { user: 'creator-only', created_at: minute(1) },
            ],
          },
        ],
        async (fixture, evidence) => {
          const { actors, journal } = fixture;
          const load = async (
            name: string,
            sort: ReviewSortOption,
            after: ReviewCursor | null = null,
          ) => {
            const id = scenarioIdOf(fixture, name);
            const url = new URL(
              buildReviewsUrl(id, sort, after),
              'http://localhost',
            );
            const response = await withIntegrationRequest(
              actors.anonymous,
              journal.ownerTag,
              () =>
                getReviews(new NextRequest(url), {
                  params: Promise.resolve({ id }),
                }),
            );
            expect(response.status).toBe(200);
            expect(response.headers.get('Cache-Control')).toBe(
              'private, no-store',
            );
            const { reviews }: ReviewPage = await response.json();
            return reviews;
          };
          const idOf = (
            kind:
              | 'creator-only'
              | 'keeper-only'
              | 'confirmed-player'
              | 'outsider',
          ) => actors[kind].identity.appUserId;

          for (const [sort, order] of [
            [
              'rating_high',
              ['confirmed-player', 'creator-only', 'keeper-only', 'outsider'],
            ],
            [
              'rating_low',
              ['creator-only', 'keeper-only', 'confirmed-player', 'outsider'],
            ],
          ] as const) {
            const reviews = await load('評価が並ぶ', sort);
            expect(reviews.map(({ userId }) => userId)).toEqual(
              order.map(idOf),
            );
          }

          for (const name of ['評価が並ぶ', '投稿の日時まで同じ']) {
            for (const sort of REVIEW_SORT_OPTIONS) {
              const all = await load(name, sort);
              expect(all).toHaveLength(4);
              for (const [index, last] of all.entries()) {
                expect(await load(name, sort, last)).toEqual(
                  all.slice(index + 1),
                );
              }
            }
          }
          completeIntegrationCheck(evidence, REVIEWS_API, 'response');
          completeIntegrationCheck(evidence, REVIEWS_ROUTE, 'response');
        },
      );
    },
  );

  test(
    '未ログインの投稿を拒否し、レビューを保存しない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-guest',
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
          const { first } = scenarioIds(fixture);
          const { actors, journal } = fixture;
          const before = await readReviews(first);
          const userId = actors.outsider.identity.appUserId;

          const created = await withIntegrationRequest(
            actors.anonymous,
            journal.ownerTag,
            () => createReview({ scenarioId: first, rating: 3 }, userId),
          );
          expect(created.success).toBe(false);
          const inserted = await actors.anonymous.client
            .from('user_reviews')
            .insert({
              user_review_id: ulid(),
              scenario_id: first,
              user_id: userId,
            });
          expect(inserted.error?.code).toBe('42501');

          expect(await readReviews(first)).toEqual(before);
          completeIntegrationCheck(evidence, PAGE, 'rls');
        },
      );
    },
  );

  test(
    'ほかの利用者としての投稿と、ほかの利用者のレビューの編集・削除は、DB を直接呼んでもできない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-others',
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
          const { first, second } = scenarioIds(fixture);
          const { actors, journal } = fixture;
          const { client } = actors.outsider;
          const outsiderId = actors.outsider.identity.appUserId;
          const playerId = actors['confirmed-player'].identity.appUserId;
          const creatorId = actors['creator-only'].identity.appUserId;
          const before = await readReviews(first);
          const target = before.find(({ user_id }) => user_id === playerId);
          if (isNil(target))
            throw new Error('ほかの利用者のレビューがありません');
          const reviewId = target.user_review_id;
          const asOutsider = <T>(run: () => Promise<T>) =>
            withIntegrationRequest(actors.outsider, journal.ownerTag, run);

          // まだレビューの無い利用者を名乗っても、投稿できない。
          const created = await asOutsider(() =>
            createReview({ scenarioId: first, rating: 1 }, creatorId),
          );
          expect(created.success).toBe(false);
          const inserted = await client.from('user_reviews').insert({
            user_review_id: ulid(),
            scenario_id: first,
            user_id: creatorId,
          });
          expect(inserted.error?.code).toBe('42501');

          for (const userId of [outsiderId, playerId]) {
            expect(
              await asOutsider(() =>
                updateReview(reviewId, { rating: 1 }, userId),
              ),
            ).toEqual({ success: true, data: null });
            expect(
              await asOutsider(() => deleteReview(reviewId, userId)),
            ).toEqual({
              success: true,
              data: false,
            });
          }
          const changed = await client
            .from('user_reviews')
            .update({ open_comment: '書き換え' })
            .eq('user_review_id', reviewId)
            .select('user_review_id');
          expect(changed).toMatchObject({ error: null, data: [] });
          const removed = await client
            .from('user_reviews')
            .delete()
            .eq('user_review_id', reviewId)
            .select('user_review_id');
          expect(removed).toMatchObject({ error: null, data: [] });
          expect(await readReviews(first)).toEqual(before);

          // 自分のレビューを、ほかの利用者のものに付け替えることもできない。
          const own = {
            user_review_id: ulid(),
            scenario_id: second,
            user_id: outsiderId,
          };
          const resource = {
            kind: 'user_reviews',
            id: own.user_review_id,
            scenarioId: second,
            userId: outsiderId,
          } as const;
          await journal.reserve(resource);
          expect(
            (await client.from('user_reviews').insert(own)).error,
          ).toBeNull();
          await journal.record(resource);
          const handedOver = await client
            .from('user_reviews')
            .update({ user_id: creatorId })
            .eq('user_review_id', own.user_review_id);
          expect(handedOver.error?.code).toBe('42501');
          expect(await readReviews(second)).toContainEqual(
            expect.objectContaining(own),
          );
          completeIntegrationCheck(evidence, PAGE, 'rls');
        },
      );
    },
  );

  test(
    '同じ利用者が同じシナリオに持つレビューは、どの経路からも2件目を作れない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-single',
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
          const { first, second } = scenarioIds(fixture);
          const { actors, journal } = fixture;
          const operator = actors['confirmed-player'];
          const userId = operator.identity.appUserId;
          const before = {
            first: await readReviews(first),
            second: await readReviews(second),
          };

          const created = await withIntegrationRequest(
            operator,
            journal.ownerTag,
            () => createReview({ scenarioId: first, rating: 1 }, userId),
          );
          expect(created.success).toBe(false);
          for (const client of [
            operator.client,
            createIntegrationAdminClient(),
          ]) {
            const inserted = await client.from('user_reviews').insert({
              user_review_id: ulid(),
              scenario_id: first,
              user_id: userId,
            });
            expect(inserted.error?.code).toBe('23505');
            // ほかのシナリオのレビューを付け替えても、2件にならない。
            const moved = await client
              .from('user_reviews')
              .update({ scenario_id: first })
              .eq('scenario_id', second)
              .eq('user_id', userId);
            expect(moved.error?.code).toBe('23505');
          }

          expect(await readReviews(first)).toEqual(before.first);
          expect(await readReviews(second)).toEqual(before.second);
          completeIntegrationCheck(evidence, PAGE, 'persist');
        },
      );
    },
  );

  test(
    'レビューの評価は1〜5の整数か評価なしだけを保存し、どの経路からもそれ以外の値を保存しない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-rating-range',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        [
          ...SEEDS,
          {
            name: 'まだ書いていない',
            sessions: [{ session_name: '卓', participants: [KEEPER] }],
          },
        ],
        async (fixture, evidence) => {
          const { first } = scenarioIds(fixture);
          const unreviewed = scenarioIdOf(fixture, 'まだ書いていない');
          const operator = fixture.actors['confirmed-player'];
          const userId = operator.identity.appUserId;
          const before = await readReviews(first);

          for (const client of [
            operator.client,
            createIntegrationAdminClient(),
          ]) {
            const save = (rating: number | null) =>
              client
                .from('user_reviews')
                .update({ rating })
                .eq('scenario_id', first)
                .eq('user_id', userId);
            for (const [rating, code] of [
              [0, CHECK_VIOLATION],
              [6, CHECK_VIOLATION],
              [-1, CHECK_VIOLATION],
              [3.5, INVALID_INTEGER],
            ] as const) {
              const inserted = await client.from('user_reviews').insert({
                user_review_id: ulid(),
                scenario_id: unreviewed,
                user_id: userId,
                rating,
              });
              expect(inserted.error?.code).toBe(code);
              expect((await save(rating)).error?.code).toBe(code);
            }
            expect(await readReviews(unreviewed)).toEqual([]);
            expect(await readReviews(first)).toEqual(before);

            for (const rating of [1, 5, null, 4]) {
              expect((await save(rating)).error).toBeNull();
              expect(await readReviews(first)).toContainEqual(
                expect.objectContaining({ user_id: userId, rating }),
              );
            }
            expect(await readReviews(first)).toEqual(before);
          }
          completeIntegrationCheck(evidence, PAGE, 'persist');
        },
      );
    },
  );

  test(
    'セッションを削除しても、紐づいたレビューは内容を変えずに残り、セッションとの紐づけだけが外れる',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-session-deleted',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        [
          {
            name: '一つ目',
            sessions: [
              { session_name: '消す卓', participants: [KEEPER] },
              { session_name: '残す卓', participants: [KEEPER] },
            ],
            reviews: [
              {
                user: 'confirmed-player',
                session: '消す卓',
                rating: 4,
                open_comment: '感想',
                spoiler_comment: '結末の感想',
              },
              { user: 'keeper-only', session: '残す卓', rating: 5 },
              { user: 'outsider', rating: 3 },
            ],
          },
        ],
        async (fixture, evidence) => {
          const scenarioId = scenarioIdOf(fixture, '一つ目');
          const sessionId = fixture.search.sessionIdByName.get('消す卓');
          if (isNil(sessionId)) throw new Error('セッションがありません');
          const before = await readReviews(scenarioId);
          expect(
            before.filter(({ session_id }) => session_id === sessionId),
          ).toHaveLength(1);

          const { error } = await createIntegrationAdminClient()
            .from('game_sessions')
            .delete()
            .eq('game_session_id', sessionId);
          expect(error).toBeNull();
          expect(await readReviews(scenarioId)).toEqual(
            before.map((review) =>
              review.session_id === sessionId
                ? { ...review, session_id: null }
                : review,
            ),
          );
          completeIntegrationCheck(evidence, PAGE, 'persist');
        },
      );
    },
  );

  test(
    'プレイ動画は、そのシナリオの分だけが登録の新しい順に最大20件並ぶ',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-order',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          {
            name: '一つ目',
            sessions: [
              {
                session_name: '卓',
                participants: [KEEPER],
                // 作った順と、登録の新しい順を変える。
                videos: Array.from({ length: VIDEO_LIMIT + 1 }, (_, index) => ({
                  user: 'keeper-only' as const,
                  created_at: minute((index * 8) % (VIDEO_LIMIT + 1)),
                })),
              },
            ],
          },
          {
            name: '二つ目',
            sessions: [
              {
                session_name: 'ほかのシナリオの卓',
                participants: [KEEPER],
                videos: [{ user: 'keeper-only', created_at: minute(59) }],
              },
            ],
          },
        ],
        async (fixture, evidence) => {
          const { videos } = await openDetail(fixture, 'anonymous', '一つ目');
          expect(videos?.map(({ createdAt }) => createdAt)).toEqual(
            Array.from({ length: VIDEO_LIMIT }, (_, index) =>
              minute(VIDEO_LIMIT - index),
            ),
          );
          completeIntegrationCheck(evidence, PAGE, 'response');
        },
      );
    },
  );

  for (const variant of [
    'anonymous',
    'creator-only',
    'keeper-only',
    'confirmed-player',
    'outsider',
  ] as const)
    test(
      `プレイ動画は、紐づいたセッションを読める人にだけ返る（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'scenario-video-access', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withScenarioSearchIntegrationFixture(
          context,
          [{ role: 'operator', actor: variant }],
          [{ name: '一つ目', sessions: VIDEO_SESSIONS }],
          async (fixture, evidence) => {
            const { sessionIdByName } = fixture.search;
            const scenarioId = scenarioIdOf(fixture, '一つ目');
            const expected = READABLE_VIDEO_SESSIONS[variant]
              .map((name) => sessionIdByName.get(name))
              .sort();
            expect(await readVideos(scenarioId)).toHaveLength(
              VIDEO_SESSIONS.length,
            );

            const direct = await fixture.actors[variant].client
              .from('video_links')
              .select('session_id')
              .eq('scenario_id', scenarioId);
            expect(direct.error).toBeNull();
            expect(
              direct.data?.map(({ session_id }) => session_id).sort(),
            ).toEqual(expected);

            const { videos } = await openDetail(fixture, variant, '一つ目');
            expect(videos?.map(({ sessionId }) => sessionId).sort()).toEqual(
              expected,
            );
            completeIntegrationCheck(evidence, PAGE, 'authorization');
          },
        );
      },
    );

  test(
    '同じ URL の動画は、シナリオとセッションが違っても2件目を保存できない',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-unique',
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
          const { first, second } = scenarioIds(fixture);
          const before = {
            first: await readVideos(first),
            second: await readVideos(second),
          };
          const [registered] = before.first;
          const [other] = before.second;
          if (isNil(registered) || isNil(other))
            throw new Error('動画がありません');
          const admin = createIntegrationAdminClient();
          for (const place of [registered, other]) {
            const { error } = await admin.from('video_links').insert({
              video_link_id: ulid(),
              scenario_id: place.scenario_id,
              session_id: place.session_id,
              created_by_id: place.created_by_id,
              video_url: registered.video_url,
            });
            expect(error?.code).toBe('23505');
          }
          const changed = await admin
            .from('video_links')
            .update({ video_url: registered.video_url })
            .eq('video_link_id', other.video_link_id);
          expect(changed.error?.code).toBe('23505');

          expect(await readVideos(first)).toEqual(before.first);
          expect(await readVideos(second)).toEqual(before.second);
          completeIntegrationCheck(evidence, PAGE, 'persist');
        },
      );
    },
  );

  test(
    'セッションを削除すると、そのセッションの動画だけが消える',
    {
      meta: {
        ledger: {
          caseId: 'scenario-video-session-deleted',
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
          const { first, second } = scenarioIds(fixture);
          const before = {
            first: await readVideos(first),
            second: await readVideos(second),
          };
          const admin = createIntegrationAdminClient();
          const { data: session } = await admin
            .from('game_sessions')
            .select('game_session_id')
            .eq('scenario_id', first)
            .eq('session_name', '遊んだ卓')
            .single();
          if (isNil(session)) throw new Error('セッションがありません');
          const sessionId = session.game_session_id;
          const remaining = before.first.filter(
            ({ session_id }) => session_id !== sessionId,
          );
          expect(before.first).toHaveLength(3);
          expect(remaining).toHaveLength(1);

          const { error } = await admin
            .from('game_sessions')
            .delete()
            .eq('game_session_id', sessionId);
          expect(error).toBeNull();
          expect(await readVideos(first)).toEqual(remaining);
          expect(await readVideos(second)).toEqual(before.second);
          completeIntegrationCheck(evidence, PAGE, 'persist');
        },
      );
    },
  );

  test(
    'シナリオを削除すると、そのシナリオのレビューと動画だけがすべて消える',
    {
      meta: {
        ledger: {
          caseId: 'scenario-review-video-scenario-deleted',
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
          const { first, second } = scenarioIds(fixture);
          const before = {
            reviews: await readReviews(second),
            videos: await readVideos(second),
          };
          expect(await readReviews(first)).toHaveLength(2);
          expect(await readVideos(first)).toHaveLength(3);
          expect(before.reviews).toHaveLength(1);
          expect(before.videos).toHaveLength(1);

          const { error } = await createIntegrationAdminClient()
            .from('scenarios')
            .delete()
            .eq('scenario_id', first);
          expect(error).toBeNull();
          expect(await readReviews(first)).toEqual([]);
          expect(await readVideos(first)).toEqual([]);
          expect(await readReviews(second)).toEqual(before.reviews);
          expect(await readVideos(second)).toEqual(before.videos);
          completeIntegrationCheck(evidence, PAGE, 'persist');
        },
      );
    },
  );
});
