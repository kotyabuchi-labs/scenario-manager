import { isNil } from 'ramda';
import { describe, expect, test } from 'vitest';

import { fixtureUserName } from '../../../../../../e2e/fixtures/fixtureUserName';
import { getUserViewModel } from '../viewModel';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import { withScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type {
  RelatedSessionSeed,
  ScenarioSeed,
} from '../../../../../../e2e/fixtures/scenarioSearch';

const PAGE = 'page:src/app/(main)/users/[id]/page.tsx';
/** ページを開かれる利用者 */
const SUBJECT = 'confirmed-player';

type ReviewSeed = NonNullable<ScenarioSeed['reviews']>[number];
type Participant = RelatedSessionSeed['participants'][number];

const participant = (
  user: Participant['user'],
  type: Participant['type'],
  status: Participant['status'] = 'CONFIRMED',
): Participant => ({ user, type, status });

const OTHER_KEEPER = participant('keeper-only', 'KEEPER');

/** 遊んだセッション1件。書かなければ、ほかの人が GM の完了した卓に PL で参加している。 */
const played = (
  session_name: string,
  schedule_date: string | null,
  values: Partial<RelatedSessionSeed> = {},
): RelatedSessionSeed => ({
  session_name,
  schedule_date,
  session_phase: 'COMPLETED',
  participants: [OTHER_KEEPER, participant(SUBJECT, 'PLAYER')],
  ...values,
});

/** 利用者のページが使う表示データを、見る人の cookie で組み立てる。 */
const openUser = async (
  { actors, journal }: ScenarioSearchIntegrationFixture,
  viewer: keyof ScenarioSearchIntegrationFixture['actors'],
) => {
  const result = await withIntegrationRequest(
    actors[viewer],
    journal.ownerTag,
    () =>
      getUserViewModel(
        `@${fixtureUserName(actors[SUBJECT].identity.appUserId)}`,
      ),
  );
  if (!result.success) throw result.error;
  if (isNil(result.data)) throw new Error('利用者を読み取れませんでした');
  const { data } = result;
  return {
    ...data,
    history: data.playHistory.months.flatMap(({ records }) =>
      records.map(({ sessionName }) => sessionName),
    ),
  };
};

describe.sequential('利用者のページの DB の結果', () => {
  for (const [viewer, history, plCount, systems] of [
    ['anonymous', ['公開の卓'], 1, ['E2Eテストシステム']],
    ['outsider', ['公開の卓'], 1, ['E2Eテストシステム']],
    [
      'keeper-only',
      ['限定の卓', '公開の卓'],
      2,
      ['E2Eテストシステム', 'E2EテストシステムB'],
    ],
    [
      'confirmed-player',
      ['限定の卓', '公開の卓'],
      2,
      ['E2Eテストシステム', 'E2EテストシステムB'],
    ],
  ] as const)
    test(
      `遊んだセッション・回数・よく遊ぶシステムは、見ている人が読めるセッションだけから作る（${viewer}）`,
      {
        meta: {
          ledger: {
            caseId: 'user-detail-readable-sessions',
            variant: viewer,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withScenarioSearchIntegrationFixture(
          context,
          [{ role: 'operator', actor: viewer }],
          [
            {
              name: '公開で遊んだシナリオ',
              system: 'a',
              sessions: [played('公開の卓', '2026-06-01T03:00:00+00:00')],
            },
            {
              name: '限定で遊んだシナリオ',
              system: 'b',
              sessions: [
                played('限定の卓', '2026-06-02T03:00:00+00:00', {
                  visibility: 'FOLLOWERS_ONLY',
                }),
              ],
            },
          ],
          async (fixture, evidence) => {
            const user = await openUser(fixture, viewer);

            expect(user.history).toEqual(history);
            expect(user.playStats).toMatchObject({ gmCount: 0, plCount });
            expect(
              user.playStats.frequentSystems.map(({ name }) => name),
            ).toEqual(systems);
            completeIntegrationCheck(evidence, PAGE, 'authorization');
          },
        );
      },
    );

  const RESPONSE = { variant: 'anonymous', binding: 'main' } as const;

  test(
    '遊んだセッションは、GM だったか参加が確定した、完了・中止のものだけになる',
    { meta: { ledger: { caseId: 'user-detail-history-scope', ...RESPONSE } } },
    async (context) => {
      const subjectAs = (
        type: Participant['type'],
        status?: Participant['status'],
      ) => ({ participants: [participant(SUBJECT, type, status)] });
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          {
            name: '遊んだシナリオ',
            sessions: [
              played(
                'GMの卓',
                '2026-06-07T03:00:00+00:00',
                subjectAs('KEEPER'),
              ),
              // GM がセッションの列か参加者の片方にしか無い卓も、GM だった卓に入る
              played('列だけのGMの卓', '2026-06-06T09:00:00+00:00', {
                keeper: SUBJECT,
                participants: [participant('outsider', 'PLAYER')],
              }),
              played('参加者だけのGMの卓', '2026-06-06T06:00:00+00:00', {
                ...subjectAs('KEEPER'),
                keeper: null,
              }),
              played(
                'PLの卓',
                '2026-06-06T03:00:00+00:00',
                subjectAs('PLAYER'),
              ),
              played(
                '観戦の卓',
                '2026-06-05T03:00:00+00:00',
                subjectAs('SPECTATOR'),
              ),
              played('中止の卓', '2026-06-04T03:00:00+00:00', {
                session_phase: 'CANCELLED',
              }),
            ],
          },
          {
            name: '遊んでいないシナリオ',
            system: 'b',
            sessions: [
              played(
                '辞退した卓',
                '2026-06-03T03:00:00+00:00',
                subjectAs('PLAYER', 'WITHDRAWN'),
              ),
              played(
                '申請だけの卓',
                '2026-06-02T03:00:00+00:00',
                subjectAs('PLAYER', 'PENDING'),
              ),
              played('ほかの人の卓', '2026-06-01T03:00:00+00:00', {
                participants: [OTHER_KEEPER, participant('outsider', 'PLAYER')],
              }),
              played('準備中の卓', '2026-06-08T03:00:00+00:00', {
                session_phase: 'PREPARATION',
              }),
              played('進行中の卓', '2026-06-09T03:00:00+00:00', {
                session_phase: 'IN_PROGRESS',
              }),
            ],
          },
        ],
        async (fixture, evidence) => {
          const user = await openUser(fixture, 'anonymous');

          expect(user.history).toEqual([
            'GMの卓',
            '列だけのGMの卓',
            '参加者だけのGMの卓',
            'PLの卓',
            '観戦の卓',
            '中止の卓',
          ]);
          // 回数とシステムも、同じ集合の完了したものから数える
          expect(user.playStats).toEqual({
            gmCount: 3,
            plCount: 1,
            frequentSystems: [{ name: 'E2Eテストシステム', count: 5 }],
          });
          completeIntegrationCheck(evidence, PAGE, 'response');
        },
      );
    },
  );

  test(
    '一覧は開催日時の新しい100件までにし、GM・PL の回数は完了したすべてのセッションから数える',
    { meta: { ledger: { caseId: 'user-detail-history-limit', ...RESPONSE } } },
    async (context) => {
      const day = (index: number) =>
        new Date(Date.UTC(2026, 0, 1 + index)).toISOString();
      // 書いた順（ID の順）は古い順。最後の2件は、初期の開催日時だけがある
      const sessions = Array.from({ length: 103 }, (_, index) => {
        const name = `卓${index}`;
        if (index === 0)
          return played(name, day(index), {
            participants: [participant(SUBJECT, 'KEEPER')],
          });
        if (index === 50)
          return played(name, day(index), { session_phase: 'CANCELLED' });
        if (index === 60)
          return played(name, day(index), {
            participants: [OTHER_KEEPER, participant(SUBJECT, 'SPECTATOR')],
          });
        return index > 100
          ? played(name, null, { scheduled_at: day(index) })
          : played(name, day(index));
      });
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [{ name: '何度も遊んだシナリオ', sessions }],
        async (fixture, evidence) => {
          const user = await openUser(fixture, 'anonymous');

          expect(user.history).toEqual(
            Array.from({ length: 100 }, (_, index) => `卓${102 - index}`),
          );
          expect(user.playHistory.isLimited).toBe(true);
          // GM の1件は一覧の100件に入らない。中止と観戦は数えない
          expect(user.playStats).toMatchObject({ gmCount: 1, plCount: 100 });
          completeIntegrationCheck(evidence, PAGE, 'response');
        },
      );
    },
  );

  test(
    '主催中の募集は、本人が GM の募集中・準備中のうち見る人が読めるものを、開催日の早い順に並べる',
    {
      meta: {
        ledger: {
          caseId: 'user-detail-recruitments',
          variant: SUBJECT,
          binding: 'main',
        },
      },
    },
    async (context) => {
      const hosted = (
        session_name: string,
        schedule_date: string | null,
        values: Partial<RelatedSessionSeed> = {},
      ) =>
        played(session_name, schedule_date, {
          session_phase: 'RECRUITING',
          participants: [participant(SUBJECT, 'KEEPER')],
          ...values,
        });
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: SUBJECT }],
        [
          {
            // 作った人は、どれも本人ではない
            name: '募集のシナリオ',
            sessions: [
              hosted('日程が未定', null),
              hosted('遅い日程', '2027-02-02T03:00:00+00:00'),
              hosted('早い日程で準備中', '2027-02-01T03:00:00+00:00', {
                session_phase: 'PREPARATION',
              }),
              // セッションの列が空で、参加者としてだけ GM の募集
              hosted('あとからGM', '2027-02-01T06:00:00+00:00', {
                keeper: null,
              }),
              hosted('GMの参加が未確定', '2027-01-06T03:00:00+00:00', {
                keeper: null,
                participants: [participant(SUBJECT, 'KEEPER', 'PENDING')],
              }),
              hosted('限定', '2027-01-01T03:00:00+00:00', {
                visibility: 'FOLLOWERS_ONLY',
              }),
              hosted('進行中', '2027-01-02T03:00:00+00:00', {
                session_phase: 'IN_PROGRESS',
              }),
              hosted('完了', '2027-01-03T03:00:00+00:00', {
                session_phase: 'COMPLETED',
              }),
              hosted('中止', '2027-01-04T03:00:00+00:00', {
                session_phase: 'CANCELLED',
              }),
              hosted('PLで参加', '2027-01-05T03:00:00+00:00', {
                participants: [OTHER_KEEPER, participant(SUBJECT, 'PLAYER')],
              }),
            ],
          },
        ],
        async (fixture, evidence) => {
          const namesFor = async (viewer: typeof SUBJECT | 'outsider') => {
            const { hostedRecruitments } = await openUser(fixture, viewer);
            return hostedRecruitments.map(({ sessionName }) => sessionName);
          };
          const publicNames = [
            '早い日程で準備中',
            'あとからGM',
            '遅い日程',
            '日程が未定',
          ];

          expect(await namesFor(SUBJECT)).toEqual(['限定', ...publicNames]);
          expect(await namesFor('outsider')).toEqual(publicNames);
          completeIntegrationCheck(evidence, PAGE, 'response');
        },
      );
    },
  );

  test(
    '書いたレビューは、本人の分だけを、書いた日時の新しい順に並べる',
    { meta: { ledger: { caseId: 'user-detail-reviews', ...RESPONSE } } },
    async (context) => {
      const review = (minute: number, rating: number): ReviewSeed => ({
        user: SUBJECT,
        rating,
        open_comment: `${minute}分の感想`,
        created_at: `2026-06-01T00:0${minute}:00`,
      });
      await withScenarioSearchIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'anonymous' }],
        [
          { name: '一つ目', reviews: [review(2, 3)] },
          {
            name: '二つ目',
            reviews: [
              review(3, 1),
              {
                user: 'outsider',
                rating: 5,
                created_at: '2026-06-01T00:04:00+00:00',
              },
            ],
          },
          { name: '三つ目', reviews: [review(1, 5)] },
        ],
        async (fixture, evidence) => {
          const { reviews, reviewCount } = await openUser(fixture, 'anonymous');

          expect(reviewCount).toBe(3);
          expect(
            reviews.map(({ scenario, rating, openComment }) => [
              scenario?.name,
              rating,
              openComment,
            ]),
          ).toEqual([
            ['二つ目', 1, '3分の感想'],
            ['一つ目', 3, '2分の感想'],
            ['三つ目', 5, '1分の感想'],
          ]);
          completeIntegrationCheck(evidence, PAGE, 'response');
        },
      );
    },
  );
});
