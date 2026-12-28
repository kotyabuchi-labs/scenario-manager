import { describe, expect, test, vi } from 'vitest';

import {
  buildCalendarAvailabilityUrl,
  buildCalendarUrl,
  buildUpcomingListUrl,
} from '../listQueries';

import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  confirmedOn,
  jstToUtc,
  KEEPER,
  PLAYER,
  participant,
  requestAs,
  withSessions,
} from '@/__tests__/helpers/sessionsIntegration';
import { GET as getAvailability } from '@/app/api/sessions/calendar/availability/route';
import { GET as getCalendar } from '@/app/api/sessions/calendar/route';
import { GET as getUpcoming } from '@/app/api/sessions/upcoming/route';

import type { ScenarioSearchIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { Actor } from '@/__tests__/helpers/sessionsIntegration';
import type { RelatedSessionSeed } from '../../../../../e2e/fixtures/scenarioSearch';
import type {
  CalendarAvailabilityData,
  CalendarData,
  UpcomingSessionPage,
  UpcomingSortOption,
} from '../interface';
import type { UpcomingListGroup } from '../upcomingGroups';

const UPCOMING = 'api:src/app/api/sessions/upcoming/route.ts#GET';
const CALENDAR = 'api:src/app/api/sessions/calendar/route.ts#GET';
const AVAILABILITY =
  'api:src/app/api/sessions/calendar/availability/route.ts#GET';

/** 「次の開催まで」が数え始める、日本時間の今日。 */
const TODAY = '2030-06-10';
/** 「次の開催まで」が使う URL。 */
const NEXT_URL = '/api/sessions/upcoming?mode=next';

// サインインの期限も時計で決まるので、時計ごとではなく「今日」だけを固定する。
vi.mock('@/lib/sessionSchedule', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/sessionSchedule')>()),
  getTokyoDate: () => TODAY,
}));

/** 閲覧者の一覧を、画面と同じ URL で取る。 */
const readList = async (
  fixture: ScenarioSearchIntegrationFixture,
  actor: Actor,
  group: UpcomingListGroup,
  sort: UpcomingSortOption = 'date_asc',
): Promise<UpcomingSessionPage> => {
  const response = await requestAs(
    fixture,
    actor,
    getUpcoming,
    buildUpcomingListUrl(sort, group, 0),
  );
  expect(response.status).toBe(200);
  return response.json();
};

const namesOf = ({ sessions }: UpcomingSessionPage) =>
  sessions.map(({ sessionName }) => sessionName);

/** 閲覧者のカレンダーに出るセッションの名前を、画面と同じ URL で取る。 */
const readCalendarNames = async (
  fixture: ScenarioSearchIntegrationFixture,
  actor: Actor,
) => {
  const response = await requestAs(
    fixture,
    actor,
    getCalendar,
    buildCalendarUrl(2030, 6),
  );
  expect(response.status).toBe(200);
  const { sessions }: CalendarData = await response.json();
  return sessions.map(({ sessionName }) => sessionName).sort();
};

describe.sequential('セッション一覧の DB の結果', () => {
  test(
    'ログインしていない呼び出しは、一覧・次の開催・カレンダー・スケジュールのどれも拒否する',
    {
      meta: {
        ledger: {
          caseId: 'session-list-guest',
          variant: 'anonymous',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'anonymous',
        [
          {
            session_name: '公開で日程確定',
            participants: [PLAYER],
            ...confirmedOn('2030-06-15', '20:00', '23:00'),
          },
          {
            session_name: '公開で調整中',
            participants: [PLAYER],
            availability: [
              {
                user: 'confirmed-player',
                start_at: jstToUtc('2030-06-16', '20:00'),
                end_at: jstToUtc('2030-06-16', '23:00'),
              },
            ],
          },
        ],
        async (fixture, evidence) => {
          const expectDenied = async (
            GET: Parameters<typeof requestAs>[2],
            url: string,
          ) => {
            const response = await requestAs(fixture, 'anonymous', GET, url);
            expect(response.status).toBe(401);
            expect(await response.json()).toEqual({
              error: expect.any(String),
            });
          };
          for (const group of ['all', 'scheduled', 'unscheduled'] as const)
            await expectDenied(
              getUpcoming,
              buildUpcomingListUrl('date_asc', group, 0),
            );
          await expectDenied(getUpcoming, NEXT_URL);
          completeIntegrationCheck(evidence, UPCOMING, 'authorization');
          await expectDenied(getCalendar, buildCalendarUrl(2030, 6));
          completeIntegrationCheck(evidence, CALENDAR, 'authorization');
          await expectDenied(
            getAvailability,
            buildCalendarAvailabilityUrl(2030, 6),
          );
          completeIntegrationCheck(evidence, AVAILABILITY, 'authorization');
        },
      );
    },
  );

  const SCOPE_SESSIONS: readonly RelatedSessionSeed[] = [
    { session_name: '参加者がいない', participants: [] },
    { session_name: 'GMがいる', participants: [KEEPER] },
    // GM は、参加者の行の状態によらず GM のままになる。
    {
      session_name: 'GMの参加の行だけ辞退',
      participants: [participant('keeper-only', 'KEEPER', 'WITHDRAWN')],
    },
    { session_name: '参加が確定', participants: [KEEPER, PLAYER] },
    {
      session_name: '承認待ち',
      participants: [participant('confirmed-player', 'PLAYER', 'PENDING')],
    },
    {
      session_name: '観戦',
      participants: [participant('confirmed-player', 'SPECTATOR')],
    },
    {
      session_name: '辞退',
      participants: [
        participant('confirmed-player', 'PLAYER', 'WITHDRAWN'),
        participant('outsider', 'PLAYER', 'WITHDRAWN'),
      ],
    },
  ];
  const juneDate = confirmedOn('2030-06-15', '20:00', '23:00');
  /** 日程が確定した公開セッション。カレンダーにも出る。 */
  const DATED_SESSIONS: readonly RelatedSessionSeed[] = [
    { session_name: '日程確定・参加者がいない', participants: [], ...juneDate },
    {
      session_name: '日程確定・参加が確定',
      participants: [KEEPER, PLAYER],
      ...juneDate,
    },
    {
      session_name: '日程確定・承認待ち',
      participants: [participant('confirmed-player', 'PLAYER', 'PENDING')],
      ...juneDate,
    },
    {
      session_name: '日程確定・辞退',
      participants: [participant('confirmed-player', 'PLAYER', 'WITHDRAWN')],
      ...juneDate,
    },
  ];
  const VISIBLE_DATED_SESSIONS = {
    'creator-only': DATED_SESSIONS.map(({ session_name }) => session_name),
    'keeper-only': ['日程確定・参加が確定'],
    'confirmed-player': ['日程確定・参加が確定', '日程確定・承認待ち'],
    outsider: [],
  } as const;
  const VISIBLE_SESSIONS = {
    'creator-only': SCOPE_SESSIONS.map(({ session_name }) => session_name),
    'keeper-only': ['GMがいる', 'GMの参加の行だけ辞退', '参加が確定'],
    'confirmed-player': ['参加が確定', '承認待ち', '観戦'],
    outsider: [],
  } as const;

  for (const variant of [
    'creator-only',
    'keeper-only',
    'confirmed-player',
    'outsider',
  ] as const)
    test(
      `一覧とカレンダーには、自分が主催者か、辞退していない参加者のセッションだけが並ぶ（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-list-scope', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          [...SCOPE_SESSIONS, ...DATED_SESSIONS],
          async (fixture, evidence) => {
            const unscheduled = VISIBLE_SESSIONS[variant];
            const scheduled = VISIBLE_DATED_SESSIONS[variant];
            for (const [group, names] of [
              ['all', [...unscheduled, ...scheduled]],
              ['unscheduled', unscheduled],
            ] as const) {
              const page = await readList(fixture, variant, group);
              expect(namesOf(page).sort()).toEqual([...names].sort());
              expect(page.totalCount).toBe(names.length);
            }
            expect(await readCalendarNames(fixture, variant)).toEqual(
              [...scheduled].sort(),
            );
            completeIntegrationCheck(evidence, UPCOMING, 'authorization');
          },
        );
      },
    );

  test(
    '開催日の有無と状態で区画に分け、完了・取り消したセッションは一覧にもカレンダーにも出さない',
    {
      meta: {
        ledger: {
          caseId: 'session-list-groups',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const participants = [PLAYER];
      const date = confirmedOn('2030-06-15', '20:00', '23:00');
      await withSessions(
        context,
        'confirmed-player',
        [
          { session_name: '日あり・募集中', participants, ...date },
          {
            session_name: '日あり・準備中',
            session_phase: 'PREPARATION',
            participants,
            ...date,
          },
          {
            session_name: '日あり・進行中',
            session_phase: 'IN_PROGRESS',
            participants,
            ...date,
          },
          {
            session_name: '日が過ぎた・準備中',
            session_phase: 'PREPARATION',
            participants,
            ...confirmedOn('2020-06-15', '20:00', '23:00'),
          },
          {
            session_name: '日あり・完了',
            session_phase: 'COMPLETED',
            participants,
            ...date,
          },
          {
            session_name: '日あり・取り消し',
            session_phase: 'CANCELLED',
            participants,
            ...date,
          },
          { session_name: '日なし・募集中', participants },
          {
            session_name: '日なし・準備中',
            session_phase: 'PREPARATION',
            participants,
          },
          {
            session_name: '日なし・進行中',
            session_phase: 'IN_PROGRESS',
            participants,
          },
          {
            session_name: '日なし・完了',
            session_phase: 'COMPLETED',
            participants,
          },
          {
            session_name: '日なし・取り消し',
            session_phase: 'CANCELLED',
            participants,
          },
        ],
        async (fixture, evidence) => {
          const expectGroup = async (
            group: UpcomingListGroup,
            names: readonly string[],
          ) => {
            const page = await readList(fixture, 'confirmed-player', group);
            expect(namesOf(page).sort()).toEqual([...names].sort());
            expect(page.totalCount).toBe(names.length);
            return page;
          };
          const scheduled = [
            '日あり・募集中',
            '日あり・準備中',
            '日あり・進行中',
            '日が過ぎた・準備中',
          ];
          const adjusting = ['日なし・準備中', '日なし・進行中'];
          const recruiting = ['日なし・募集中'];
          await expectGroup('scheduled', scheduled);
          const unscheduled = await expectGroup('unscheduled', [
            ...adjusting,
            ...recruiting,
          ]);
          expect(unscheduled.recruitingCount).toBe(recruiting.length);
          await expectGroup('adjusting', adjusting);
          await expectGroup('recruiting', recruiting);
          await expectGroup('all', [...scheduled, ...adjusting, ...recruiting]);
          expect(await readCalendarNames(fixture, 'confirmed-player')).toEqual(
            ['日あり・募集中', '日あり・準備中', '日あり・進行中'].sort(),
          );
          completeIntegrationCheck(evidence, UPCOMING, 'response');
        },
      );
    },
  );

  test(
    '開催日順は開催日と開始時刻の早い順・作成の古い順、登録日順は作成の新しい順に並ぶ',
    {
      meta: {
        ledger: {
          caseId: 'session-list-order',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const participants = [PLAYER];
      const createdOn = (day: string) => ({
        created_at: `2026-01-${day}T00:00:00.000Z`,
      });
      // 作る順・開催日の順・作成日時の順を、どれも違う並びにする。
      await withSessions(
        context,
        'confirmed-player',
        [
          {
            session_name: '開催2番目',
            participants,
            ...createdOn('01'),
            ...confirmedOn('2030-06-16', '20:00', '23:00'),
          },
          {
            session_name: '開催3番目',
            participants,
            ...createdOn('03'),
            ...confirmedOn('2030-07-01', '10:00', '12:00'),
          },
          {
            session_name: '開催1番目',
            participants,
            ...createdOn('02'),
            ...confirmedOn('2030-06-15', '20:00', '23:00'),
          },
          // 開催日が同じ3件。作る順は、開始時刻とも作成の順とも逆にする。
          {
            session_name: '同じ日の夜',
            participants,
            ...createdOn('07'),
            ...confirmedOn('2030-07-10', '20:00', '23:00'),
          },
          {
            session_name: '同じ日の昼・あとに作成',
            participants,
            ...createdOn('09'),
            ...confirmedOn('2030-07-10', '13:00', '17:00'),
          },
          {
            session_name: '同じ日の昼・先に作成',
            participants,
            ...createdOn('08'),
            ...confirmedOn('2030-07-10', '13:00', '15:00'),
          },
          { session_name: '未定・2番目', participants, ...createdOn('05') },
          {
            session_name: '未定・3番目',
            session_phase: 'PREPARATION',
            participants,
            ...createdOn('06'),
          },
          { session_name: '未定・1番目', participants, ...createdOn('04') },
        ],
        async (fixture, evidence) => {
          const names = async (
            group: UpcomingListGroup,
            sort: UpcomingSortOption,
          ) =>
            namesOf(await readList(fixture, 'confirmed-player', group, sort));
          expect(await names('scheduled', 'date_asc')).toEqual([
            '開催1番目',
            '開催2番目',
            '開催3番目',
            '同じ日の昼・先に作成',
            '同じ日の昼・あとに作成',
            '同じ日の夜',
          ]);
          expect(await names('unscheduled', 'date_asc')).toEqual([
            '未定・1番目',
            '未定・2番目',
            '未定・3番目',
          ]);
          expect(await names('scheduled', 'created_desc')).toEqual([
            '同じ日の昼・あとに作成',
            '同じ日の昼・先に作成',
            '同じ日の夜',
            '開催3番目',
            '開催1番目',
            '開催2番目',
          ]);
          expect(await names('unscheduled', 'created_desc')).toEqual([
            '未定・3番目',
            '未定・2番目',
            '未定・1番目',
          ]);
          completeIntegrationCheck(evidence, UPCOMING, 'response');
        },
      );
    },
  );

  test(
    'カードの人数は、参加が確定した GM と PL だけを数える',
    {
      meta: {
        ledger: {
          caseId: 'session-list-participant-count',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessions(
        context,
        'confirmed-player',
        [
          {
            session_name: '申請中と観戦がいる',
            participants: [
              KEEPER,
              PLAYER,
              participant('creator-only', 'SPECTATOR'),
              participant('outsider', 'PLAYER', 'PENDING'),
            ],
          },
          {
            session_name: '辞退した人がいる',
            participants: [
              PLAYER,
              participant('outsider', 'PLAYER', 'WITHDRAWN'),
            ],
          },
        ],
        async (fixture, evidence) => {
          const { sessions } = await readList(
            fixture,
            'confirmed-player',
            'unscheduled',
          );
          expect(
            Object.fromEntries(
              sessions.map((session) => [
                session.sessionName,
                [session.confirmedCount, session.maxParticipantCount],
              ]),
            ),
          ).toEqual({
            申請中と観戦がいる: [2, 4],
            辞退した人がいる: [1, 4],
          });
          completeIntegrationCheck(evidence, UPCOMING, 'response');
        },
      );
    },
  );

  const NEXT_SESSIONS: readonly RelatedSessionSeed[] = [
    {
      session_name: '昨日',
      participants: [KEEPER, PLAYER],
      ...confirmedOn('2030-06-09', '20:00', '23:00'),
    },
    // 日本時間では今日、UTC では昨日になる時刻。
    {
      session_name: '今日の深夜',
      participants: [KEEPER],
      ...confirmedOn(TODAY, '00:30', '02:00'),
    },
    {
      session_name: '今日で承認待ち',
      participants: [participant('confirmed-player', 'PLAYER', 'PENDING')],
      ...confirmedOn(TODAY, '20:00', '23:00'),
    },
    {
      session_name: '明日で完了',
      session_phase: 'COMPLETED',
      participants: [PLAYER],
      ...confirmedOn('2030-06-11', '10:00', '12:00'),
    },
    {
      session_name: '明日で取り消し',
      session_phase: 'CANCELLED',
      participants: [PLAYER],
      ...confirmedOn('2030-06-11', '10:00', '12:00'),
    },
    {
      session_name: '明日だが調整中',
      participants: [PLAYER],
      ...confirmedOn('2030-06-11', '10:00', '12:00'),
      schedule_phase: 'ADJUSTING',
    },
    {
      session_name: '明後日の夜',
      participants: [PLAYER],
      ...confirmedOn('2030-06-12', '20:00', '23:00'),
    },
    {
      session_name: '明後日の昼',
      participants: [PLAYER],
      ...confirmedOn('2030-06-12', '13:00', '15:00'),
    },
  ];
  const NEXT_SESSION = {
    'creator-only': ['今日の深夜', `${TODAY}T00:30:00+09:00`],
    'keeper-only': ['今日の深夜', `${TODAY}T00:30:00+09:00`],
    'confirmed-player': ['明後日の昼', '2030-06-12T13:00:00+09:00'],
  } as const;

  for (const variant of [
    'creator-only',
    'keeper-only',
    'confirmed-player',
  ] as const)
    test(
      `次の開催は、主催者か参加が確定した、今日以降で最も早いセッションになる（${variant}）`,
      {
        meta: {
          ledger: { caseId: 'session-list-next', variant, binding: 'main' },
        },
      },
      async (context) => {
        await withSessions(
          context,
          variant,
          NEXT_SESSIONS,
          async (fixture, evidence) => {
            const response = await requestAs(
              fixture,
              variant,
              getUpcoming,
              NEXT_URL,
            );
            expect(response.status).toBe(200);
            const [sessionName, startsAt] = NEXT_SESSION[variant];
            expect(await response.json()).toEqual({
              gameSessionId: fixture.search.sessionIdByName.get(sessionName),
              sessionName,
              startsAt,
              today: TODAY,
            });
            completeIntegrationCheck(evidence, UPCOMING, 'response');
          },
        );
      },
    );

  test(
    'カレンダーに重ねるスケジュールは、自分が出したものだけを返す',
    {
      meta: {
        ledger: {
          caseId: 'session-list-availability-own',
          variant: 'creator-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      const range = (date: string) => ({
        start_at: jstToUtc(date, '20:00'),
        end_at: jstToUtc(date, '23:00'),
      });
      // 作成者は、参加者のスケジュールも DB から読める。
      await withSessions(
        context,
        'creator-only',
        [
          {
            session_name: '二人が出した',
            participants: [PLAYER],
            availability: [
              { user: 'creator-only', ...range('2030-06-15') },
              { user: 'confirmed-player', ...range('2030-06-16') },
            ],
          },
          {
            session_name: '他人だけが出した',
            participants: [PLAYER],
            availability: [
              { user: 'confirmed-player', ...range('2030-06-17') },
            ],
          },
        ],
        async (fixture, evidence) => {
          const response = await requestAs(
            fixture,
            'creator-only',
            getAvailability,
            buildCalendarAvailabilityUrl(2030, 6),
          );
          expect(response.status).toBe(200);
          const { blocks }: CalendarAvailabilityData = await response.json();
          expect(
            blocks.map(({ sessionName, startAt }) => [
              sessionName,
              new Date(startAt).toISOString(),
            ]),
          ).toEqual([['二人が出した', jstToUtc('2030-06-15', '20:00')]]);
          completeIntegrationCheck(evidence, AVAILABILITY, 'authorization');
        },
      );
    },
  );
});
