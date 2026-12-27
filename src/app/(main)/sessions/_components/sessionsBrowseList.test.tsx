import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildUpcomingListUrl } from '../listQueries';
import { getSessionCardActionLabel } from '../sessionCardAction';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import {
  card,
  cardNames,
  chooseSort,
  createScheduledSession,
  createSession,
  groupFilter,
  querySection,
  sectionRegion,
  setupSessionsBrowse,
} from '@/__tests__/helpers/sessionsBrowse';

import type { UpcomingSession } from '../interface';

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const SCHEDULED = '参加予定';
const UNSCHEDULED = '日程調整・募集中';
const FETCH_ERROR =
  'セッションの一覧を取得できませんでした。もう一度お試しください。';

const decided = createScheduledSession('決まった卓', [
  { date: '2026-12-12', from: '13:00', to: '17:00' },
]);
const decidedLater = createScheduledSession('あとの卓', [
  { date: '2026-12-20', from: '20:00', to: '23:00' },
]);
const adjusting = createSession('調整中の卓', { sessionPhase: 'PREPARATION' });
const ongoing = createSession('進行中の卓', { sessionPhase: 'IN_PROGRESS' });
const adjustingLater = createSession('調整中の卓その2', {
  sessionPhase: 'PREPARATION',
});
const recruiting = createSession('募集中の卓');
const sessions = [
  decided,
  decidedLater,
  adjusting,
  ongoing,
  adjustingLater,
  recruiting,
];

const failedResponse = () => new Response(null, { status: 500 });
const isList = (url: URL, group: string) =>
  url.pathname === '/api/sessions/upcoming' &&
  url.searchParams.get('group') === group;

const group = (name: string) =>
  groupFilter().getByRole('radio', { name: new RegExp(`^${name}`) });
const waitForCards = () => screen.findAllByRole('article');
const toggle = (name: string) =>
  within(sectionRegion(name)).getByRole('button', { name: new RegExp(name) });

const tearDown = () => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
};
const forEachCase = createForEachCase({ setUp: () => {}, tearDown });
afterEach(tearDown);

describe('表示の切り替え', () => {
  it(
    '指定せずに開くと「すべて」を選び、両方の区画を出す',
    { meta: { criteria: ['sessions.list.group.default-all'] } },
    async () => {
      setupSessionsBrowse({ sessions });
      await waitForCards();
      expect(group('すべて')).toBeChecked();
      expect(sectionRegion(SCHEDULED)).toBeVisible();
      expect(sectionRegion(UNSCHEDULED)).toBeVisible();
    },
  );

  it(
    '「参加予定」を選ぶと、その区画だけを出す',
    { meta: { criteria: ['sessions.list.group.scheduled-only'] } },
    async () => {
      const { user } = setupSessionsBrowse({ sessions });
      await waitForCards();
      await user.click(group('参加予定'));
      await waitFor(() =>
        expect(querySection(UNSCHEDULED)).not.toBeInTheDocument(),
      );
      expect(cardNames(SCHEDULED)).toEqual(['決まった卓', 'あとの卓']);
    },
  );

  it(
    '選んだ切り替えは、ページを読み込み直しても残る',
    { meta: { criteria: ['sessions.list.group.url-persists'] } },
    async () => {
      const { user, reload } = setupSessionsBrowse({ sessions });
      await waitForCards();
      await user.click(group('日程調整'));
      await waitFor(() => expect(group('日程調整')).toBeChecked());

      reload();
      await waitForCards();
      expect(group('日程調整')).toBeChecked();
      expect(group('すべて')).not.toBeChecked();
      expect(querySection(SCHEDULED)).not.toBeInTheDocument();
      expect(cardNames(UNSCHEDULED)).toEqual([
        '調整中の卓',
        '進行中の卓',
        '調整中の卓その2',
      ]);
    },
  );

  it(
    'それぞれの切り替えに、選んだときに出るセッションの件数を出す',
    {
      meta: {
        criteria: [
          'sessions.list.group.counts',
          'sessions.list.group.counts-total',
          'sessions.list.a11y.count-label',
        ],
      },
    },
    async () => {
      const { user } = setupSessionsBrowse({ sessions });
      await waitForCards();
      expect(group('すべて')).toHaveAccessibleName('すべて6件');
      const expected = [
        { name: '参加予定', count: 2, section: SCHEDULED },
        { name: '日程調整', count: 3, section: UNSCHEDULED },
        { name: '募集中', count: 1, section: UNSCHEDULED },
      ];
      for (const { name, count } of expected) {
        expect(group(name)).toHaveAccessibleName(`${name}${count}件`);
      }
      // 「すべて」は2つの区画の件数の合計
      expect(toggle(SCHEDULED)).toHaveAccessibleDescription('2件');
      expect(toggle(UNSCHEDULED)).toHaveAccessibleDescription('4件');

      for (const { name, count, section } of expected) {
        await user.click(group(name));
        await waitFor(() => {
          expect(group(name)).toBeChecked();
          expect(cardNames(section)).toHaveLength(count);
        });
        expect(group(name)).toHaveAccessibleName(`${name}${count}件`);
        expect(toggle(section)).toHaveAccessibleDescription(`${count}件`);
      }
    },
  );

  it(
    '区画の見出しを押すとカードが隠れ、もう一度押すと出る。キーボードでも開閉できる',
    {
      meta: {
        criteria: [
          'sessions.list.group.collapse',
          'sessions.list.a11y.section-toggle',
        ],
      },
    },
    async () => {
      const { user } = setupSessionsBrowse({ sessions });
      const title = await screen.findByText('決まった卓');
      const other = screen.getByText('募集中の卓');
      const button = toggle(SCHEDULED);
      const expectOpen = (isOpen: boolean) => {
        expect(button).toHaveAttribute('aria-expanded', String(isOpen));
        if (isOpen) expect(title).toBeVisible();
        else expect(title).not.toBeVisible();
        expect(other).toBeVisible();
      };
      expectOpen(true);
      await user.click(button);
      expectOpen(false);
      await user.click(button);
      expectOpen(true);
      for (const key of ['{Enter}', ' ']) {
        await user.keyboard(key);
        expectOpen(false);
        await user.keyboard(key);
        expectOpen(true);
      }
    },
  );
});

describe('区画への振り分け', () => {
  // 選び方は API が決める（sessionList.integration.test.ts）。画面は、区画ごとに取った結果をそのまま並べる。
  it(
    '何も指定せずに開くと開催日順を選び、開催日の有無で2つの区画に分けて出す',
    {
      meta: {
        criteria: [
          'sessions.list.sort.default-date',
          'sessions.list.sort.unscheduled-oldest-first',
          'sessions.list.group.scheduled-section',
          'sessions.list.group.unscheduled-section',
          'sessions.list.scope.past-date-kept',
        ],
      },
    },
    async () => {
      const past = createScheduledSession('日が過ぎた卓', [
        { date: '2026-12-01', from: '13:00', to: '17:00' },
      ]);
      const { fetcher } = setupSessionsBrowse({
        sessions: [past, ...sessions],
      });
      await waitForCards();
      expect(
        screen.getByRole('combobox', { name: '各グループ内の並び替え' }),
      ).toHaveTextContent('開催日順');
      expect(cardNames(SCHEDULED)).toEqual([
        '日が過ぎた卓',
        '決まった卓',
        'あとの卓',
      ]);
      expect(cardNames(UNSCHEDULED)).toEqual([
        '調整中の卓',
        '進行中の卓',
        '調整中の卓その2',
        '募集中の卓',
      ]);
      for (const name of ['scheduled', 'unscheduled'] as const)
        expect(fetcher).toHaveBeenCalledWith(
          buildUpcomingListUrl('date_asc', name, 0),
          expect.anything(),
        );
    },
  );

  it(
    '「日程調整」は準備中・進行中、「募集中」は募集中のセッションだけを出す',
    {
      meta: {
        criteria: [
          'sessions.list.group.adjusting',
          'sessions.list.group.recruiting',
        ],
      },
    },
    async () => {
      const { user } = setupSessionsBrowse({ sessions });
      await waitForCards();
      await user.click(group('日程調整'));
      await waitFor(() =>
        expect(cardNames(UNSCHEDULED)).toEqual([
          '調整中の卓',
          '進行中の卓',
          '調整中の卓その2',
        ]),
      );
      await user.click(group('募集中'));
      await waitFor(() =>
        expect(cardNames(UNSCHEDULED)).toEqual(['募集中の卓']),
      );
    },
  );
});

describe('並び替えと URL の条件', () => {
  it(
    '「登録日順」を選ぶと、両方の区画を作成の新しい順に取り直して並べる',
    { meta: { criteria: ['sessions.list.sort.created-desc'] } },
    async () => {
      const { user } = setupSessionsBrowse({
        sessions,
        // 登録日順で取ったときだけ、別の並びを返す
        respond: ({ searchParams }) => {
          if (searchParams.get('sort') !== 'created_desc') return undefined;
          const newest =
            searchParams.get('group') === 'scheduled'
              ? [decidedLater, decided]
              : [recruiting, adjustingLater, ongoing, adjusting];
          return Response.json({
            sessions: newest,
            totalCount: newest.length,
            recruitingCount: newest.filter((session) => session === recruiting)
              .length,
          });
        },
      });
      await waitForCards();
      await chooseSort(user, '登録日順');
      await waitFor(() => {
        expect(cardNames(SCHEDULED)).toEqual(['あとの卓', '決まった卓']);
        expect(cardNames(UNSCHEDULED)).toEqual([
          '募集中の卓',
          '調整中の卓その2',
          '進行中の卓',
          '調整中の卓',
        ]);
      });
    },
  );

  it(
    '選んだ並び替えは、ページを読み込み直しても残る',
    { meta: { criteria: ['sessions.list.sort.url-persists'] } },
    async () => {
      const { user, reload } = setupSessionsBrowse({ sessions });
      await waitForCards();
      await chooseSort(user, '登録日順');
      const select = () =>
        screen.getByRole('combobox', { name: '各グループ内の並び替え' });
      await waitFor(() => expect(select()).toHaveTextContent('登録日順'));
      reload();
      await waitForCards();
      expect(select()).toHaveTextContent('登録日順');
    },
  );

  it(
    '決められた値以外を指定した条件は、既定の表示にする',
    {
      meta: {
        criteria: [
          'sessions.list.input.invalid-group',
          'sessions.list.input.invalid-sort',
          'sessions.list.input.invalid-view',
        ],
      },
    },
    async () => {
      await forEachCase(
        ['group=unscheduled', 'upcomingSort=seats_desc', 'view=week'],
        async (query) => {
          const { fetcher } = setupSessionsBrowse({
            url: `/sessions?${query}`,
            sessions,
          });
          await waitForCards();
          expect(group('すべて')).toBeChecked();
          expect(
            screen.getByRole('combobox', { name: '各グループ内の並び替え' }),
          ).toHaveTextContent('開催日順');
          expect(
            screen.getByRole('radio', { name: 'リスト表示' }),
          ).toBeChecked();
          expect(cardNames(SCHEDULED)).toEqual(['決まった卓', 'あとの卓']);
          expect(cardNames(UNSCHEDULED)).toHaveLength(4);
          // 取得も既定の条件で行う
          expect(fetcher).toHaveBeenCalledWith(
            buildUpcomingListUrl('date_asc', 'scheduled', 0),
            expect.anything(),
          );
        },
      );
    },
  );
});

describe('続きの読み込み', () => {
  const many = Array.from({ length: 45 }, (_, index) =>
    createSession(`卓${index + 1}`),
  );
  const names = many.map(({ sessionName }) => sessionName);
  const loadMore = () => screen.queryByRole('button', { name: 'もっと見る' });

  it(
    '最初に20件を出し、「もっと見る」で最大20件ずつ後ろに足し、出し終えるとボタンを消す',
    {
      meta: {
        criteria: [
          'sessions.list.paging.first-page',
          'sessions.list.paging.load-more',
          'sessions.list.paging.end',
        ],
      },
    },
    async () => {
      const { user } = setupSessionsBrowse({ sessions: many });
      await waitForCards();
      expect(cardNames(UNSCHEDULED)).toEqual(names.slice(0, 20));

      await user.click(
        await screen.findByRole('button', { name: 'もっと見る' }),
      );
      await waitFor(() =>
        expect(cardNames(UNSCHEDULED)).toEqual(names.slice(0, 40)),
      );
      await user.click(
        await screen.findByRole('button', { name: 'もっと見る' }),
      );
      await waitFor(() => expect(cardNames(UNSCHEDULED)).toEqual(names));
      expect(loadMore()).not.toBeInTheDocument();
    },
  );

  it(
    '続きの取得に失敗すると、出ているカードを残して失敗を知らせ、再試行できる',
    { meta: { criteria: ['sessions.list.error.load-more-named'] } },
    async () => {
      let isFailing = true;
      const { user } = setupSessionsBrowse({
        sessions: many,
        respond: ({ searchParams }) =>
          isFailing && searchParams.get('offset') === '20'
            ? failedResponse()
            : undefined,
      });
      await user.click(
        await screen.findByRole('button', { name: 'もっと見る' }),
      );
      const alert = await screen.findByRole('alert');
      expect(sectionRegion(UNSCHEDULED)).toContainElement(alert);
      expect(alert).toHaveTextContent(FETCH_ERROR);
      expect(cardNames(UNSCHEDULED)).toEqual(names.slice(0, 20));

      isFailing = false;
      await user.click(within(alert).getByRole('button', { name: '再試行' }));
      await waitFor(() =>
        expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
      );
      expect(cardNames(UNSCHEDULED).slice(0, 20)).toEqual(names.slice(0, 20));
    },
  );
});

describe('カードの内容', () => {
  /** 1件だけ並べて、そのカードを返す */
  const showCard = async (session: UpcomingSession) => {
    setupSessionsBrowse({ sessions: [session] });
    return card(session.sessionName || (session.scenario?.name ?? ''));
  };

  it(
    'セッション名が空なら、シナリオ名をタイトルにする',
    { meta: { criteria: ['sessions.list.card.title-fallback'] } },
    async () => {
      setupSessionsBrowse({ sessions: [createSession('')] });
      await card('深淵の呼び声');
      expect(cardNames(UNSCHEDULED)).toEqual(['深淵の呼び声']);
    },
  );

  it(
    '開催日が未定なら「未定」と約の所要時間を、確定していれば開始と終了の時刻を出す',
    {
      meta: {
        criteria: [
          'sessions.list.card.unscheduled-date',
          'sessions.list.card.time-range',
        ],
      },
    },
    async () => {
      setupSessionsBrowse({ sessions: [decided, adjusting] });
      const unscheduled = within(await card('調整中の卓'));
      expect(unscheduled.getByText('未定')).toBeVisible();
      expect(unscheduled.getByText('約3〜4時間')).toBeVisible();
      expect(unscheduled.queryByRole('time')).not.toBeInTheDocument();

      const scheduled = within(await card('決まった卓'));
      expect(scheduled.getByRole('time')).toHaveTextContent('12月12日（土）');
      expect(scheduled.getByText('13:00〜17:00')).toBeVisible();
      expect(scheduled.queryByText('未定')).not.toBeInTheDocument();
      expect(scheduled.queryByText(/約/)).not.toBeInTheDocument();
    },
  );

  it(
    '募集の上限があれば、確定した人の数と上限を出す',
    { meta: { criteria: ['sessions.list.card.participant-count'] } },
    async () => {
      const limited = within(
        await showCard(
          createSession('上限あり', {
            confirmedCount: 3,
            maxParticipantCount: 4,
          }),
        ),
      );
      expect(limited.getByText('3 / 4人')).toBeVisible();
    },
  );

  it(
    '募集の上限が0なら、確定した人の数だけを出す',
    { meta: { criteria: ['sessions.list.card.participant-count-no-limit'] } },
    async () => {
      const unlimited = within(
        await showCard(
          createSession('上限なし', {
            confirmedCount: 3,
            maxParticipantCount: 0,
          }),
        ),
      );
      expect(unlimited.getByText('3人')).toBeVisible();
    },
  );

  it(
    '作成した人には「主催」を、参加の種類に応じて「GM」「PL」「観戦」を出す',
    { meta: { criteria: ['sessions.list.card.roles#label'] } },
    async () => {
      const labels = ['主催', 'GM', 'PL', '観戦'];
      await forEachCase(
        [
          { isOrganizer: true, myRole: null, shown: ['主催'] },
          { isOrganizer: true, myRole: 'KEEPER', shown: ['主催', 'GM'] },
          { isOrganizer: false, myRole: 'KEEPER', shown: ['GM'] },
          { isOrganizer: false, myRole: 'PLAYER', shown: ['PL'] },
          { isOrganizer: false, myRole: 'SPECTATOR', shown: ['観戦'] },
        ] as const,
        async ({ shown, ...roles }) => {
          const view = within(await showCard(createSession('役割の卓', roles)));
          expect(
            labels.filter((label) => view.queryByText(label) !== null),
          ).toEqual(shown);
        },
      );
    },
  );

  it(
    '申請の確認・スケジュールの提出・承認待ちの順に、いま要る行動を1つだけ出す',
    {
      meta: {
        criteria: [
          'sessions.list.card.action-review-applications#label',
          'sessions.list.card.action-submit-availability',
          'sessions.list.card.action-awaiting-approval',
          'sessions.list.card.action-default',
          'sessions.list.card.action-priority',
        ],
      },
    },
    async () => {
      const actions = [
        '申請を確認',
        'スケジュールを提出',
        '承認待ち',
        '詳細を見る',
      ];
      const host = { isHost: true, myParticipantStatus: null } as const;
      const player = {
        isHost: false,
        myParticipantStatus: 'CONFIRMED',
      } as const;
      const missing = { hasAvailabilitySubmission: false } as const;
      const preparation = { sessionPhase: 'PREPARATION' } as const;
      await forEachCase(
        [
          [{ ...host, pendingApplicationCount: 1 }, '申請を確認'],
          [{ ...host, ...missing, pendingApplicationCount: 1 }, '申請を確認'],
          [{ ...host, ...missing }, 'スケジュールを提出'],
          [{ ...player, ...missing }, 'スケジュールを提出'],
          [{ ...player, ...missing, ...preparation }, 'スケジュールを提出'],
          [
            { ...player, ...missing, sessionPhase: 'IN_PROGRESS' },
            '詳細を見る',
          ],
          [{ ...player, ...missing, schedulePhase: 'CONFIRMED' }, '詳細を見る'],
          [
            { isHost: false, myParticipantStatus: 'PENDING', ...missing },
            '承認待ち',
          ],
          [player, '詳細を見る'],
          [{ ...player, pendingApplicationCount: 1 }, '詳細を見る'],
          [host, '詳細を見る'],
        ] satisfies [Partial<UpcomingSession>, string][],
        async ([state, expected]) => {
          const session = createSession('行動の卓', state);
          // 行動は、一覧の取得と同じ規則で決める
          const view = within(
            await showCard({
              ...session,
              actionLabel: getSessionCardActionLabel(session),
            }),
          );
          expect(
            actions.filter((action) => view.queryByText(action) !== null),
          ).toEqual([expected]);
        },
      );
    },
  );

  it(
    'シナリオの画像・概要・タグは、取得の結果に入っていても出さない',
    { meta: { criteria: ['sessions.list.card.no-spoiler'] } },
    async () => {
      const session = createSession('ネタバレの無い卓', {
        confirmedCount: 1,
        maxParticipantCount: 4,
      });
      const scenario = {
        ...session.scenario,
        scenarioImageUrl: 'https://example.com/spoiler.png',
        description: '真犯人は執事',
        tags: [{ name: '館もの' }],
      };
      setupSessionsBrowse({
        respond: (url) =>
          isList(url, 'unscheduled')
            ? Response.json({
                sessions: [{ ...session, scenario }],
                totalCount: 1,
                recruitingCount: 1,
              })
            : undefined,
      });
      const element = await card('ネタバレの無い卓');
      expect(element.querySelector('img, picture')).toBeNull();
      expect(element.innerHTML).not.toMatch(/spoiler|真犯人|館もの/);
    },
  );
});

describe('取得の途中・失敗・空', () => {
  it(
    '取得している間は、区画ごとに読み込み中の仮の表示を出す',
    { meta: { criteria: ['sessions.list.loading.section'] } },
    async () => {
      const { promise, resolve } = Promise.withResolvers<undefined>();
      setupSessionsBrowse({
        sessions,
        respond: () => promise,
      });
      for (const section of [SCHEDULED, UNSCHEDULED]) {
        expect(
          within(sectionRegion(section)).getByRole('status', {
            name: `${section}を読み込み中`,
          }),
        ).toBeVisible();
      }
      expect(screen.queryAllByRole('article')).toEqual([]);

      resolve(undefined);
      await waitForCards();
      await waitFor(() =>
        expect(
          screen.queryByRole('status', { name: /を読み込み中$/ }),
        ).not.toBeInTheDocument(),
      );
    },
  );

  it(
    '片方の区画の取得に失敗すると、その区画だけで知らせ、再試行でカードを出す',
    {
      meta: {
        criteria: [
          'sessions.list.error.section-fetch-named',
          'sessions.list.error.section-retry',
          'sessions.list.a11y.errors-announced',
        ],
      },
    },
    async () => {
      await forEachCase(
        [
          {
            failed: 'scheduled',
            region: SCHEDULED,
            other: UNSCHEDULED,
            count: 2,
            otherCount: 4,
          },
          {
            failed: 'unscheduled',
            region: UNSCHEDULED,
            other: SCHEDULED,
            count: 4,
            otherCount: 2,
          },
        ],
        async ({ failed, region, other, count, otherCount }) => {
          let isFailing = true;
          const { user } = setupSessionsBrowse({
            sessions,
            respond: (url) =>
              isFailing && isList(url, failed) ? failedResponse() : undefined,
          });
          const alert = await within(sectionRegion(region)).findByRole('alert');
          expect(alert).toHaveTextContent(FETCH_ERROR);
          await waitFor(() =>
            expect(cardNames(other)).toHaveLength(otherCount),
          );
          expect(cardNames(region)).toEqual([]);

          isFailing = false;
          await user.click(
            within(alert).getByRole('button', { name: '再試行' }),
          );
          await waitFor(() => expect(cardNames(region)).toHaveLength(count));
          expect(screen.queryByRole('alert')).not.toBeInTheDocument();
          expect(cardNames(other)).toHaveLength(otherCount);
        },
      );
    },
  );

  it(
    '参加予定が無ければ、その旨と、募集一覧・作成の画面へのボタンを出す',
    {
      meta: {
        criteria: [
          'sessions.list.empty.scheduled',
          'sessions.list.empty.scheduled-create',
        ],
      },
    },
    async () => {
      setupSessionsBrowse({ sessions: [adjusting] });
      const region = within(sectionRegion(SCHEDULED));
      expect(
        await region.findByText('参加予定のセッションはありません'),
      ).toBeVisible();
      expect(
        region.getByRole('link', { name: '公開卓を探す' }),
      ).toHaveAttribute('href', '/recruitments');
      expect(
        region.getByRole('link', { name: 'セッションを作成する' }),
      ).toHaveAttribute('href', '/sessions/new');
    },
  );

  it(
    '日程が決まっていないセッションが無ければ、切り替えに合わせた文を出す',
    {
      meta: {
        criteria: [
          'sessions.list.empty.unscheduled',
          'sessions.list.empty.adjusting',
          'sessions.list.empty.recruiting',
        ],
      },
    },
    async () => {
      await forEachCase(
        [
          {
            url: '/sessions',
            others: [decided],
            message: '日程未定のセッションはありません',
          },
          {
            url: '/sessions?group=adjusting',
            others: [decided, recruiting],
            message: '日程調整中のセッションはありません',
          },
          {
            url: '/sessions?group=recruiting',
            others: [decided, adjusting],
            message: '募集中のセッションはありません',
          },
        ],
        async ({ url, others, message }) => {
          setupSessionsBrowse({ url, sessions: others });
          expect(
            await within(sectionRegion(UNSCHEDULED)).findByText(message),
          ).toBeVisible();
          expect(cardNames(UNSCHEDULED)).toEqual([]);
        },
      );
    },
  );
});

describe('見出しと領域', () => {
  it(
    '一覧の見出しの最上位は「セッション」の h1 で、区画は見出しの名前の領域になる',
    { meta: { criteria: ['sessions.list.a11y.page-heading'] } },
    async () => {
      setupSessionsBrowse({ sessions });
      await waitForCards();
      expect(
        screen
          .getAllByRole('heading', { level: 1 })
          .map(({ textContent }) => textContent),
      ).toEqual(['セッション']);
      for (const name of [SCHEDULED, UNSCHEDULED]) {
        const region = sectionRegion(name);
        const heading = within(region).getByRole('heading', { level: 2 });
        expect(region).toHaveAttribute('aria-labelledby', heading.id);
        expect(heading).toHaveTextContent(name);
      }
    },
  );
});
