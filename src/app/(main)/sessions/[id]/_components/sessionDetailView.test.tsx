import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cancelledSession,
  completedSession,
  mockSession,
} from '../__mocks__/detailMocks';
import { TimelineSection } from './TimelineSection';

import {
  applicant,
  CREATOR_ID,
  createDetail,
  createMember,
  definitionList,
  gm,
  intro,
  MANAGERS,
  NON_MANAGERS,
  openSessionDetail,
  player,
  region,
  statValue,
  TODAY,
} from '@/__tests__/helpers/sessionDetail';
import { err } from '@/types/result';

import type { SessionDetail, SessionLink } from '../../interface';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../actions', () => import('@/__tests__/helpers/sessionDetailActions'));
vi.mock('../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../../../scenarios/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../scenarios/adapter')>()),
  getAllSystems: vi.fn(),
}));
vi.mock('../channelTemplateViewModel', () => ({
  loadChannelTemplateView: vi.fn(),
}));
vi.mock('../schedule/availability/adapter', () => ({
  hasUserAvailabilitySubmission: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));

// 1つの test の中で画面を何度も開くため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const title = () => screen.getByRole('heading', { level: 1 });
/** 確定した日程（日本時間）。渡した順を保つ。 */
const confirmedOn = (
  ...blocks: { date: string; from: string; to: string }[]
): Partial<SessionDetail> => ({
  schedulePhase: 'CONFIRMED',
  scheduleDate: null,
  scheduleConfirmedAt: '2026-03-10T10:00:00Z',
  scheduleTimeBlocks: blocks.map(({ date, from, to }, index) => ({
    gameScheduleTimeBlockId: `block-${index}`,
    sessionId: mockSession.gameSessionId,
    startAt: `${date}T${from}:00+09:00`,
    endAt: `${date}T${to}:00+09:00`,
    blockOrder: index + 1,
    createdAt: '2026-03-10T10:00:00Z',
    updatedAt: '2026-03-10T10:00:00Z',
    createdBy: CREATOR_ID,
  })),
});

const createLink = (overrides: Partial<SessionLink>): SessionLink => ({
  linkId: 'link',
  sessionId: mockSession.gameSessionId,
  linkType: 'DISCORD',
  url: 'https://discord.gg/example',
  label: null,
  createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-01T10:00:00Z',
  ...overrides,
});

/** 区画のレベル2の見出しの文 */
const headingOf = (section: HTMLElement) =>
  within(section).getAllByRole('heading', { level: 2 })[0]?.textContent ?? '';

const memberCard = (name: string) => {
  const card = region('参加者').getByText(name).closest('li');
  if (isNil(card)) throw new Error(`参加者のカードがありません: ${name}`);
  return within(card);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T03:00:00Z`) });
  return () => vi.useRealTimers();
});

describe('セッション詳細の見出し', () => {
  it(
    'セッション名をレベル1の見出しにし、今のフェーズのバッジを添える',
    {
      meta: {
        criteria: [
          'sessions.detail.view.heading',
          'sessions.detail.view.phase-badge',
        ],
      },
    },
    async () => {
      for (const [sessionPhase, label] of [
        ['RECRUITING', '募集中'],
        ['PREPARATION', '準備中'],
        ['IN_PROGRESS', '進行中'],
        ['COMPLETED', '完了'],
        ['CANCELLED', '中止'],
      ] as const) {
        await openSessionDetail({
          session: createDetail({ sessionName: '雨の館', sessionPhase }),
        });
        expect(title()).toHaveAccessibleName('雨の館');
        expect(intro().getByText(label, { exact: true })).toBeVisible();
      }
    },
  );

  it(
    '初心者歓迎のセッションにだけ「初心者歓迎」を表示する',
    { meta: { criteria: ['sessions.detail.view.beginner-badge'] } },
    async () => {
      await openSessionDetail({
        session: createDetail({ isBeginnerFriendly: true }),
      });
      expect(intro().getByText('初心者歓迎')).toBeVisible();

      await openSessionDetail({
        session: createDetail({ isBeginnerFriendly: false }),
      });
      expect(intro().queryByText('初心者歓迎')).toBeNull();
    },
  );

  it(
    'シナリオが決まっていれば、基本情報のシナリオ名がシナリオの詳細へのリンクになる',
    { meta: { criteria: ['sessions.detail.view.basic-info-scenario-link'] } },
    async () => {
      await openSessionDetail();
      expect(
        region('基本情報').getByRole('link', { name: '深淵の呼び声' }),
      ).toHaveAttribute('href', '/scenarios/01HSCENARIO000000000000001');

      await openSessionDetail({ session: createDetail({ scenario: null }) });
      expect(region('基本情報').queryByRole('link')).toBeNull();
    },
  );

  it(
    '主催者だけに「あなたが主催」を表示する',
    { meta: { criteria: ['sessions.detail.view.host-chip'] } },
    async () => {
      for (const viewerId of MANAGERS) {
        await openSessionDetail({ viewerId });
        expect(intro().getByText('あなたが主催')).toBeVisible();
      }
      for (const viewerId of NON_MANAGERS) {
        await openSessionDetail({ viewerId });
        expect(screen.queryByText('あなたが主催')).toBeNull();
      }
    },
  );
});

describe('セッション詳細の開催の情報', () => {
  it(
    '開催日・時間・参加者の数・想定時間を表示し、上限があれば「確定数 / 上限人」にする',
    {
      meta: {
        criteria: [
          'sessions.detail.view.stats',
          'sessions.detail.view.stats-capacity',
        ],
      },
    },
    async () => {
      const schedule = confirmedOn({
        date: '2026-03-20',
        from: '20:00',
        to: '23:00',
      });
      await openSessionDetail({
        session: createDetail({ ...schedule, maxParticipantCount: 5 }),
      });
      expect(statValue('開催日')).toBe('3月20日（金）');
      expect(statValue('時間')).toBe('20:00〜23:00');
      // 申請中の人は数えない
      expect(statValue('参加者')).toBe('2 / 5人');
      expect(statValue('想定時間')).toBe('3〜4時間');

      await openSessionDetail({
        session: createDetail({ ...schedule, maxParticipantCount: 0 }),
      });
      expect(statValue('参加者')).toBe('2人');
    },
  );

  it(
    '開催日が決まっていなければ「未定」にする',
    { meta: { criteria: ['sessions.detail.view.date-undecided'] } },
    async () => {
      await openSessionDetail();
      expect(statValue('開催日')).toBe('未定');
    },
  );

  it(
    '時間が決まっていなければ、開催日が決まっていても時間を「未定」にする',
    { meta: { criteria: ['sessions.detail.view.time-undecided'] } },
    async () => {
      await openSessionDetail();
      expect(statValue('時間')).toBe('未定');

      await openSessionDetail({
        session: createDetail({ scheduleDate: '2026-03-20' }),
      });
      expect(statValue('開催日')).toBe('3月20日（金）');
      expect(statValue('時間')).toBe('未定');
    },
  );

  it(
    '日程が複数あれば、日本時間の今日以降でいちばん近い日程を開催日と開催までのカードに使う',
    { meta: { criteria: ['sessions.detail.view.next-schedule'] } },
    async () => {
      const session = createDetail(
        confirmedOn(
          { date: '2026-03-25', from: '20:00', to: '23:00' },
          { date: '2026-03-10', from: '20:00', to: '23:00' },
          { date: '2026-03-18', from: '13:00', to: '17:00' },
        ),
      );
      // UTC では前日でも、日本時間で日付が変わっていれば変わった日を今日とする
      for (const { now, date, days } of [
        { now: '2026-03-17T14:59:00Z', date: '3月18日（水）', days: '1日' },
        { now: '2026-03-17T15:00:00Z', date: '3月18日（水）', days: '今日' },
        { now: '2026-03-18T15:00:00Z', date: '3月25日（水）', days: '6日' },
      ]) {
        vi.setSystemTime(new Date(now));
        await openSessionDetail({ session });
        expect(statValue('開催日')).toBe(date);
        const countdown = region('開催まで');
        expect(countdown.getByText(date)).toBeVisible();
        expect(
          countdown.getByText((_, element) => element?.textContent === days),
        ).toBeVisible();
      }
    },
  );

  it(
    '開催までのカードに日数・日時・確定した参加者の数を表示し、過ぎた日程と進行中・完了・中止では出さない',
    { meta: { criteria: ['sessions.detail.view.countdown'] } },
    async () => {
      const card = (name: string) => screen.queryByRole('region', { name });
      const on = (date: string) =>
        confirmedOn({ date, from: '20:00', to: '23:00' });

      for (const sessionPhase of ['RECRUITING', 'PREPARATION'] as const) {
        await openSessionDetail({
          session: createDetail({ ...on('2026-03-20'), sessionPhase }),
        });
        expect(card('開催まで')).toHaveTextContent('3日');
        expect(card('開催まで')).toHaveTextContent(
          '3月20日（金） 20:00〜23:00',
        );
        expect(card('開催まで')).toHaveTextContent('参加確定 2 / 5人');

        await openSessionDetail({
          session: createDetail({ ...on(TODAY), sessionPhase }),
        });
        expect(card('開催まで')).toHaveTextContent('今日');

        await openSessionDetail({ session: createDetail({ sessionPhase }) });
        expect(card('開催日程')).toHaveTextContent('未定');
        expect(card('開催日程')).toHaveTextContent('参加確定 2 / 5人');

        await openSessionDetail({
          session: createDetail({ ...on('2026-03-16'), sessionPhase }),
        });
        expect(card('開催まで')).toBeNull();
        expect(card('開催日程')).toBeNull();
      }
      for (const sessionPhase of [
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
      ] as const) {
        await openSessionDetail({
          session: createDetail({ ...on('2026-03-20'), sessionPhase }),
        });
        expect(card('開催まで')).toBeNull();
        expect(card('開催日程')).toBeNull();
      }
    },
  );

  it(
    'キャラシの提出の数は主催者だけに、確定したプレイヤーのうち登録した人数で表示する',
    { meta: { criteria: ['sessions.detail.view.countdown-sheets'] } },
    async () => {
      const session = createDetail({
        participants: [
          gm,
          player,
          createMember('未登録の人'),
          createMember('観戦の人', {
            participantType: 'SPECTATOR',
            characterSheetUrl: 'https://example.com/sheet/spectator',
          }),
          { ...applicant, characterSheetUrl: 'https://example.com/sheet/x' },
        ],
      });
      for (const viewerId of MANAGERS) {
        await openSessionDetail({ session, viewerId });
        expect(
          screen.getByRole('region', { name: '開催日程' }),
        ).toHaveTextContent('キャラシ提出 1 / 2人');
      }
      for (const viewerId of NON_MANAGERS) {
        await openSessionDetail({ session, viewerId });
        expect(screen.queryByText(/キャラシ提出/)).toBeNull();
      }
    },
  );

  it(
    'セッションの取得に失敗すると、失敗の文と再試行のボタンを表示する',
    { meta: { criteria: ['sessions.detail.view.load-failed'] } },
    async () => {
      await openSessionDetail({ result: err(new Error('接続できません')) });
      expect(
        screen.getByText('セッションを取得できませんでした'),
      ).toBeVisible();
      expect(screen.getByRole('button', { name: '再試行' })).toBeEnabled();
      expect(screen.queryByText('接続できません')).toBeNull();
    },
  );
});

describe('セッション詳細の本文', () => {
  it(
    '目次と本文の欄が同じ順に並び、募集内容とGMメモは中身と権限があるときだけ出る',
    {
      meta: {
        criteria: ['sessions.detail.view.toc', 'sessions.detail.a11y.sections'],
      },
    },
    async () => {
      const all = [
        '基本情報',
        '募集内容',
        '参加者',
        '会場・ツール',
        'GMメモ',
        'タイムライン',
      ];
      const without = (label: string) => all.filter((name) => name !== label);
      const cases = [
        { viewerId: CREATOR_ID, description: '募集文', expected: all },
        {
          viewerId: CREATOR_ID,
          description: '',
          expected: without('募集内容'),
        },
        {
          viewerId: player.userId,
          description: '募集文',
          expected: without('GMメモ'),
        },
      ];
      for (const { viewerId, description, expected } of cases) {
        await openSessionDetail({
          viewerId,
          session: createDetail({ sessionDescription: description }),
        });
        const links = within(
          screen.getByRole('navigation', { name: '目次' }),
        ).getAllByRole('link');
        expect(links.map(({ textContent }) => textContent)).toEqual(expected);

        // 名前の付いた区画のうち、レベル2の見出しの文がそのまま名前になっているもの
        const sections = screen
          .getAllByRole('region')
          .filter((element) => all.includes(headingOf(element)));
        expect(sections.map(headingOf)).toEqual(expected);
        for (const [index, section] of sections.entries()) {
          expect(section).toHaveAccessibleName(expected[index]);
          // 目次のリンク先は、同じ順の欄（または欄を包む要素）
          const target = links[index]?.getAttribute('href')?.slice(1) ?? '';
          expect(document.getElementById(target)).toContainElement(section);
        }
      }
    },
  );

  it(
    '基本情報に6項目を名前と値の組で表示し、決まっていない項目は「未設定」にする',
    { meta: { criteria: ['sessions.detail.info.items'] } },
    async () => {
      await openSessionDetail();
      expect(definitionList(region('基本情報'))).toEqual([
        ['シナリオ', '深淵の呼び声'],
        ['システム', 'クトゥルフ神話TRPG'],
        ['最大人数', '5人（PL）'],
        ['公開範囲', '全体公開'],
        ['GM', 'GMの人'],
        ['作成日', '2026年2月1日'],
      ]);

      await openSessionDetail({
        viewerId: CREATOR_ID,
        session: createDetail({
          scenario: null,
          keeper: null,
          keeperId: null,
          participants: [],
          maxParticipantCount: 0,
          visibility: 'FOLLOWERS_ONLY',
          // 日本時間では翌日になる時刻
          createdAt: '2026-02-01T15:00:00Z',
        }),
      });
      expect(definitionList(region('基本情報'))).toEqual([
        ['シナリオ', '未設定'],
        ['システム', '未設定'],
        ['最大人数', '制限なし'],
        ['公開範囲', 'フォロワーのみ'],
        ['GM', '未設定'],
        ['作成日', '2026年2月2日'],
      ]);
    },
  );

  it(
    '募集文があれば「募集内容」の欄に表示する',
    { meta: { criteria: ['sessions.detail.info.description'] } },
    async () => {
      await openSessionDetail({
        session: createDetail({ sessionDescription: '初めての方も歓迎します' }),
      });
      expect(
        region('募集内容').getByText('初めての方も歓迎します'),
      ).toBeVisible();
    },
  );

  it(
    '主催者と参加が確定した人の会場・ツールにリンクをラベルで並べ、ラベルが無ければ種類の名前、リンクが無ければ案内を表示する',
    { meta: { criteria: ['sessions.detail.links.member-list'] } },
    async () => {
      for (const viewerId of [CREATOR_ID, player.userId]) {
        await openSessionDetail({
          viewerId,
          session: createDetail({
            links: [
              createLink({ linkId: 'a', label: '卓のサーバー' }),
              createLink({
                linkId: 'b',
                linkType: 'CCFOLIA',
                url: 'https://ccfolia.com/rooms/example',
              }),
              createLink({
                linkId: 'c',
                linkType: 'OTHER',
                url: 'https://example.com/',
                // 画面から省いて追加すると、空の文で保存される
                label: '',
              }),
            ],
          }),
        });
        expect(
          region('会場・ツール')
            .getAllByRole('link')
            .map((link) => [link.textContent, link.getAttribute('href')]),
        ).toEqual([
          ['卓のサーバー', 'https://discord.gg/example'],
          ['ココフォリア', 'https://ccfolia.com/rooms/example'],
          ['その他', 'https://example.com/'],
        ]);

        await openSessionDetail({
          viewerId,
          session: createDetail({ links: [] }),
        });
        expect(
          region('会場・ツール').getByText('リンクはまだ追加されていません'),
        ).toBeVisible();
      }
    },
  );

  it(
    '参加が確定した人でも主催者でもない利用者には、リンクの代わりに公開範囲を伝える',
    { meta: { criteria: ['sessions.detail.links.members-only-badge'] } },
    async () => {
      const session = createDetail({
        links: [createLink({ label: '卓のサーバー' })],
      });
      const notice = '参加者だけに表示';
      for (const viewerId of [applicant.userId, 'id-無関係の人', null]) {
        await openSessionDetail({ viewerId, session });
        const tools = region('会場・ツール');
        expect(tools.getByText(notice)).toBeVisible();
        expect(tools.queryByRole('link')).toBeNull();
      }

      await openSessionDetail({ viewerId: player.userId, session });
      const tools = region('会場・ツール');
      expect(tools.getByRole('link', { name: '卓のサーバー' })).toBeVisible();
      expect(tools.queryByText(notice)).toBeNull();
    },
  );

  it(
    'リンクの編集と削除のボタンの名前で、どのリンクのボタンかが分かる',
    { meta: { criteria: ['sessions.detail.a11y.link-buttons'] } },
    async () => {
      await openSessionDetail({
        viewerId: CREATOR_ID,
        session: createDetail({
          links: [
            createLink({ linkId: 'a', label: '卓のサーバー' }),
            createLink({ linkId: 'b', linkType: 'CCFOLIA' }),
          ],
        }),
      });
      for (const name of ['卓のサーバー', 'ココフォリア']) {
        const tools = region('会場・ツール');
        expect(
          tools.getByRole('button', { name: `${name}を編集` }),
        ).toBeEnabled();
        expect(
          tools.getByRole('button', { name: `${name}を削除` }),
        ).toBeEnabled();
      }
    },
  );
});

describe('セッション詳細の参加者', () => {
  const spectator = createMember('観戦の人', { participantType: 'SPECTATOR' });
  const newcomer = createMember('未登録の人');

  it(
    '確定した参加者だけを GM・プレイヤー・観戦者の順に並べ、作成者に主催の印を付ける',
    { meta: { criteria: ['sessions.detail.members.confirmed-only'] } },
    async () => {
      const creator = createMember('作成した人', { userId: CREATOR_ID });
      await openSessionDetail({
        // 申請中の人は主催者の画面でも、参加者の欄には並ばない
        viewerId: CREATOR_ID,
        session: createDetail({
          maxParticipantCount: 0,
          participants: [spectator, applicant, creator, gm],
        }),
      });
      const cards = region('参加者').getAllByRole('listitem');
      expect(
        cards.map((card) =>
          within(card)
            .getAllByTestId('badge')
            .map(({ textContent }) => textContent),
        ),
      ).toEqual([['GM'], ['主催', 'PL'], ['観戦']]);
      for (const [index, name] of [
        'GMの人',
        '作成した人',
        '観戦の人',
      ].entries())
        expect(cards[index]).toHaveTextContent(name);
      expect(region('参加者').queryByText('申請中の人')).toBeNull();
    },
  );

  it(
    '見出しの横に「確定数 / 上限人」を表示し、空いている数だけ空き席を並べる',
    { meta: { criteria: ['sessions.detail.members.count-and-vacancy'] } },
    async () => {
      for (const { maxParticipantCount, count, vacancies } of [
        { maxParticipantCount: 4, count: '2 / 4人', vacancies: 2 },
        { maxParticipantCount: 2, count: '2 / 2人', vacancies: 0 },
        { maxParticipantCount: 0, count: '2人', vacancies: 0 },
      ]) {
        await openSessionDetail({
          session: createDetail({ maxParticipantCount }),
        });
        const heading = region('参加者').getByRole('heading', { level: 2 });
        expect(heading.nextElementSibling).toHaveTextContent(
          new RegExp(`^${count}$`),
        );
        expect(region('参加者').queryAllByText('空き席')).toHaveLength(
          vacancies,
        );
      }
    },
  );

  it(
    '確定した参加者も空き席も無ければ「まだ参加者はいません」を表示する',
    { meta: { criteria: ['sessions.detail.members.empty'] } },
    async () => {
      const empty = { maxParticipantCount: 0, participants: [applicant] };
      await openSessionDetail({ session: createDetail(empty) });
      expect(region('参加者').getByText('まだ参加者はいません')).toBeVisible();

      await openSessionDetail({
        session: createDetail({ ...empty, maxParticipantCount: 1 }),
      });
      expect(region('参加者').queryByText('まだ参加者はいません')).toBeNull();
    },
  );

  it(
    '参加者のカードに、参加の種類と見る人に応じたキャラシの状態を表示する',
    { meta: { criteria: ['sessions.detail.members.sheet-status'] } },
    async () => {
      const session = createDetail({
        participants: [gm, player, newcomer, spectator],
      });
      const viewers = [
        ...[...MANAGERS, newcomer.userId].map((viewerId) => ({
          viewerId,
          missing: 'キャラシ未提出',
        })),
        ...[player.userId, 'id-無関係の人', null].map((viewerId) => ({
          viewerId,
          missing: 'キャラシなし',
        })),
      ];
      for (const { viewerId, missing } of viewers) {
        await openSessionDetail({ session, viewerId });
        expect(
          memberCard('プレイヤーの人').getByText('キャラシあり'),
        ).toBeVisible();
        expect(memberCard('未登録の人').getByText(missing)).toBeVisible();
        expect(memberCard('GMの人').getByText('キャラシ不要')).toBeVisible();
        expect(memberCard('観戦の人').getByText('キャラシ不要')).toBeVisible();
      }
    },
  );

  it(
    'キャラシの URL へのリンクは主催者と本人にだけ出し、ほかの人には有無だけを伝える',
    { meta: { criteria: ['sessions.detail.access.sheet-url-visibility'] } },
    async () => {
      const link = () =>
        memberCard('プレイヤーの人').queryByRole('link', {
          name: 'キャラシあり',
        });
      for (const viewerId of [...MANAGERS, player.userId]) {
        await openSessionDetail({ viewerId });
        expect(link()).toHaveAttribute('href', player.characterSheetUrl);
      }
      for (const viewerId of [
        newcomer.userId,
        spectator.userId,
        applicant.userId,
        'id-無関係の人',
        null,
      ]) {
        await openSessionDetail({
          viewerId,
          session: createDetail({
            participants: [gm, player, newcomer, spectator, applicant],
          }),
        });
        expect(link()).toBeNull();
        expect(
          memberCard('プレイヤーの人').getByText('キャラシあり'),
        ).toBeVisible();
        expect(document.body.innerHTML).not.toContain(player.characterSheetUrl);
      }
    },
  );
});

describe('セッション詳細のタイムライン', () => {
  const rows = () =>
    region('タイムライン')
      .getAllByRole('listitem')
      .map((row) => row.querySelector('p')?.textContent);

  it(
    '作成・申請・承認・日程の確定・完了を、起きた日時の新しい順に並べる',
    { meta: { criteria: ['sessions.detail.timeline.events'] } },
    async () => {
      await openSessionDetail({
        session: createDetail({
          ...confirmedOn({ date: '2026-03-14', from: '20:00', to: '23:00' }),
          sessionPhase: 'COMPLETED',
          createdAt: '2026-02-01T10:00:00Z',
          completedAt: '2026-03-14T15:00:00Z',
          // 先に並ぶ人の承認が、後に並ぶ人の申請より新しい
          participants: [
            { ...player, approvedAt: '2026-02-05T09:00:00Z' },
            { ...gm, appliedAt: '2026-02-02T13:00:00Z' },
          ],
        }),
      });
      expect(rows()).toEqual([
        'セッションを完了',
        '日程を3月14日（土）20:00に確定',
        'プレイヤーの人さんの参加を承認',
        'GMの人さんの参加を承認',
        'GMの人さんが参加を申請',
        'プレイヤーの人さんが参加を申請',
        'セッションを作成',
      ]);
    },
  );

  it(
    '作成と同じ日時の出来事があれば、作成をいちばん下にする',
    { meta: { criteria: ['sessions.detail.timeline.created-last'] } },
    async () => {
      const at = '2026-02-01T10:00:00Z';
      await openSessionDetail({
        session: createDetail({
          createdAt: at,
          participants: [{ ...gm, appliedAt: at, approvedAt: at }],
        }),
      });
      expect(rows()).toHaveLength(3);
      expect(rows().at(-1)).toBe('セッションを作成');
    },
  );

  it(
    '申請中の人の申請は、主催者と本人のタイムラインにだけ出る',
    { meta: { criteria: ['sessions.detail.access.pending-visibility'] } },
    async () => {
      const applied = '申請中の人さんが参加を申請';
      for (const viewerId of [...MANAGERS, applicant.userId]) {
        await openSessionDetail({ viewerId });
        expect(rows()).toContain(applied);
      }
      for (const viewerId of [player.userId, 'id-無関係の人', null]) {
        await openSessionDetail({ viewerId });
        expect(rows()).not.toContain(applied);
        expect(document.body).not.toHaveTextContent('申請中の人');
      }
    },
  );
});

describe('出来事の無いタイムライン', () => {
  it(
    '「まだ記録はありません」を表示する',
    { meta: { criteria: ['sessions.detail.timeline.empty-named'] } },
    () => {
      // 画面では作成の出来事が必ずあるので、欄だけを描く
      render(<TimelineSection events={[]} />);
      const timeline = region('タイムライン');
      expect(timeline.getByText('まだ記録はありません')).toBeVisible();
      expect(timeline.queryByRole('list')).toBeNull();
    },
  );
});

describe('主催者でない利用者のセッション詳細', () => {
  it(
    '編集・リンクの操作・進行状況・セッションの操作・GMメモは、主催者にだけ表示する',
    {
      meta: {
        criteria: [
          'sessions.detail.access.edit-hidden',
          'sessions.detail.access.link-controls-hidden',
          'sessions.detail.access.progress-hidden',
          'sessions.detail.access.menu-hidden',
          'sessions.detail.access.memo-manager-only-display',
        ],
      },
    },
    async () => {
      const managerOnly = () => [
        ...screen.queryAllByRole('button', { name: '基本情報を編集' }),
        ...screen.queryAllByRole('button', { name: 'リンクを追加' }),
        ...screen.queryAllByRole('button', { name: /サーバーを(編集|削除)$/ }),
        ...screen.queryAllByRole('region', { name: '進行状況' }),
        ...screen.queryAllByRole('button', { name: 'セッションの操作' }),
        ...screen.queryAllByRole('region', { name: 'GMメモ' }),
        ...screen.queryAllByRole('link', { name: 'GMメモ' }),
      ];
      const session = createDetail({ sessionMemo: '犯人は執事' });
      for (const viewerId of MANAGERS) {
        await openSessionDetail({ session, viewerId });
        expect(managerOnly()).toHaveLength(8);
        expect(region('GMメモ').getByText('犯人は執事')).toBeVisible();
      }
      for (const viewerId of NON_MANAGERS) {
        await openSessionDetail({ session, viewerId });
        expect(managerOnly()).toEqual([]);
        expect(document.body.innerHTML).not.toContain('犯人は執事');
      }
    },
  );
});

describe('セッションの進行と操作の表示', () => {
  const phases = [
    'RECRUITING',
    'PREPARATION',
    'IN_PROGRESS',
    'COMPLETED',
  ] as const;
  const menuItems = async () => {
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'セッションの操作' }));
    await screen.findByRole('menu');
    return screen
      .getAllByRole('menuitem')
      .map(({ textContent }) => textContent);
  };

  it(
    '進行状況に4つの段を並べ、今の段に aria-current を、済んだ段にチェックの印を付ける',
    {
      meta: {
        criteria: [
          'sessions.detail.phase.stepper',
          'sessions.detail.a11y.stepper-current',
        ],
      },
    },
    async () => {
      for (const [current, sessionPhase] of phases.entries()) {
        await openSessionDetail({
          viewerId: CREATOR_ID,
          session: createDetail({ sessionPhase }),
        });
        const steps = region('進行状況').getAllByRole('listitem');
        expect(steps).toHaveLength(4);
        for (const [index, label] of [
          '募集中',
          '準備中',
          '進行中',
          '完了',
        ].entries()) {
          const step = steps[index];
          expect(step).toHaveTextContent(label);
          expect(step?.getAttribute('aria-current')).toBe(
            index === current ? 'step' : null,
          );
          expect(step?.querySelector('svg') !== null).toBe(index < current);
          expect(step?.textContent?.includes('（済み）')).toBe(index < current);
        }
      }
    },
  );

  it(
    '主催者に、募集中と準備中の段階に合うスケジュールと日程の導線を表示する',
    { meta: { criteria: ['sessions.detail.phase.schedule-links'] } },
    async () => {
      const base = `/sessions/${mockSession.gameSessionId}/schedule`;
      for (const [hasSubmitted, label] of [
        [false, 'スケジュールを提出'],
        [true, 'スケジュールを更新'],
      ] as const) {
        await openSessionDetail({ viewerId: CREATOR_ID, hasSubmitted });
        expect(await menuItems()).toContain(label);
        push.mockClear();
        await userEvent.click(screen.getByRole('menuitem', { name: label }));
        expect(push).toHaveBeenCalledExactlyOnceWith(
          expect.stringContaining(`${base}/availability`),
        );
      }

      const progressLink = (name: string) =>
        region('進行状況').queryByRole('link', { name });
      await openSessionDetail({
        viewerId: CREATOR_ID,
        session: createDetail({ sessionPhase: 'PREPARATION' }),
      });
      expect(progressLink('日程を確定する')?.getAttribute('href')).toContain(
        `${base}/confirm`,
      );
      expect(progressLink('確定日程を編集')).toBeNull();

      await openSessionDetail({
        viewerId: CREATOR_ID,
        session: createDetail({
          ...confirmedOn({ date: '2026-03-20', from: '20:00', to: '23:00' }),
          sessionPhase: 'PREPARATION',
        }),
      });
      expect(progressLink('確定日程を編集')?.getAttribute('href')).toContain(
        `${base}/confirm`,
      );
      expect(progressLink('日程を確定する')).toBeNull();
    },
  );

  it(
    '日程の調整中なら、確定した参加者の操作カードにスケジュールの導線を表示する',
    { meta: { criteria: ['sessions.detail.phase.participant-schedule-link'] } },
    async () => {
      const link = () =>
        screen.queryByRole('link', { name: /^スケジュールを/ });
      for (const sessionPhase of ['RECRUITING', 'PREPARATION'] as const) {
        for (const [hasSubmitted, label] of [
          [false, 'スケジュールを提出'],
          [true, 'スケジュールを更新'],
        ] as const) {
          await openSessionDetail({
            viewerId: player.userId,
            hasSubmitted,
            session: createDetail({ sessionPhase }),
          });
          expect(
            region('参加中のセッション')
              .getByRole('link', { name: label })
              .getAttribute('href'),
          ).toContain(
            `/sessions/${mockSession.gameSessionId}/schedule/availability`,
          );
        }
      }
      for (const sessionPhase of [
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
      ] as const) {
        await openSessionDetail({
          viewerId: player.userId,
          session: createDetail({ sessionPhase }),
        });
        expect(link()).toBeNull();
      }
      await openSessionDetail({
        viewerId: player.userId,
        session: createDetail(
          confirmedOn({ date: '2026-03-20', from: '20:00', to: '23:00' }),
        ),
      });
      expect(link()).toBeNull();
    },
  );

  it(
    '準備中の主催者に、進行中へ手で進める操作は表示しない',
    { meta: { criteria: ['sessions.detail.phase.no-manual-start'] } },
    async () => {
      const schedules = [
        {},
        confirmedOn({ date: '2026-03-20', from: '20:00', to: '23:00' }),
      ];
      for (const [index, schedule] of schedules.entries()) {
        await openSessionDetail({
          viewerId: CREATOR_ID,
          session: createDetail({ ...schedule, sessionPhase: 'PREPARATION' }),
        });
        const progress = region('進行状況');
        const isAdjusting = index === 0;
        expect(
          screen.queryByRole('button', { name: /開始|進行中/ }),
        ).toBeNull();
        expect(progress.getAllByRole('link')).toHaveLength(1);
        expect(
          progress.getAllByRole('button').map((button) => button.ariaLabel),
        ).toEqual(['セッションの操作']);
        expect(await menuItems()).toEqual([
          ...(isAdjusting ? ['スケジュールを提出'] : []),
          '募集を再開する',
          ...(isAdjusting ? [] : ['日程を再調整する']),
          'セッションを取り消す',
        ]);
      }
    },
  );

  it(
    '進行中のセッションの主催者に、進行状況の欄で「セッションを完了にする」を表示する',
    { meta: { criteria: ['sessions.detail.phase.in-progress-complete'] } },
    async () => {
      for (const viewerId of MANAGERS) {
        await openSessionDetail({
          viewerId,
          session: createDetail({ sessionPhase: 'IN_PROGRESS' }),
        });
        expect(
          region('進行状況').getByRole('button', {
            name: 'セッションを完了にする',
          }),
        ).toBeEnabled();
      }
    },
  );

  it(
    '終わっていないセッションでは「セッションを取り消す」を選べ、完了と中止ではフェーズを進める操作も取り消しも出ない',
    {
      meta: {
        criteria: [
          'sessions.detail.cancel.entry',
          'sessions.detail.phase.no-actions-when-ended',
        ],
      },
    },
    async () => {
      for (const sessionPhase of [
        'RECRUITING',
        'PREPARATION',
        'IN_PROGRESS',
      ] as const) {
        await openSessionDetail({
          viewerId: CREATOR_ID,
          session: createDetail({ sessionPhase }),
        });
        expect(await menuItems()).toContain('セッションを取り消す');
      }
      for (const session of [completedSession, cancelledSession]) {
        await openSessionDetail({ viewerId: CREATOR_ID, session });
        const progress = region('進行状況');
        expect(progress.queryByRole('button')).toBeNull();
        expect(progress.queryByRole('link')).toBeNull();
        expect(
          screen.queryByRole('button', {
            name: /セッションの操作|締め切る|完了にする|取り消す/,
          }),
        ).toBeNull();
      }
    },
  );
});
