import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ErrorPage from './error';
import UserProfilePage, { generateMetadata } from './page';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { getCurrentUserId } from '@/lib/currentUser';
import * as supabaseServer from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、DB の応答だけを各テストで決める。
const { createClient: createSupabaseClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

vi.mock('@/lib/currentUser');

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const USER_ID = '01HUSER0000000000000000001';
const OTHER_ID = '01HUSER0000000000000000002';
const AVATAR = `/api/avatars/${USER_ID}/0123456789abcdef0123456789abcdef.webp`;

const userRow = {
  user_name: 'shiori_gm',
  nickname: 'しおり',
  bio: '月に2〜3卓ほど回しています。',
  image: null as string | null,
  created_at: '2026-10-31T15:00:00',
  lastlogin_at: '2026-12-02T15:00:00' as string | null,
};
type Tables = Database['public']['Tables'];
type UserRow = Omit<typeof userRow, 'bio'> & { bio: string | null };

type PlayRole = 'KEEPER' | 'PLAYER' | 'SPECTATOR';

const scenarioOf = (systemName: string, name = '霧に沈む街') => ({
  scenario_id: 'scenario-1',
  name,
  system: { name: systemName },
});

type PlayValues = Partial<
  Pick<
    Tables['game_sessions']['Row'],
    'session_name' | 'session_phase' | 'scheduled_at'
  >
> & { scenario?: null };

/** 遊んだセッション1件。role は本人の役割で、参加者は本人とほかの1人と、辞退した1人。 */
const playRow = (
  id: string,
  startsAt: string | null,
  role: PlayRole,
  values: PlayValues = {},
) => ({
  game_session_id: id,
  session_name: id,
  session_phase: 'COMPLETED',
  keeper_id: role === 'KEEPER' ? USER_ID : OTHER_ID,
  schedule_date: startsAt,
  scheduled_at: null,
  scenario: scenarioOf('クトゥルフ神話TRPG'),
  participants: [
    {
      user_id: USER_ID,
      participant_type: role,
      participant_status: 'CONFIRMED',
      user: { nickname: 'しおり', image: null },
    },
    {
      user_id: OTHER_ID,
      participant_type: role === 'KEEPER' ? 'PLAYER' : 'KEEPER',
      participant_status: 'CONFIRMED',
      user: { nickname: 'みなと', image: null },
    },
    {
      user_id: '01HUSER0000000000000000003',
      participant_type: 'PLAYER',
      participant_status: 'WITHDRAWN',
      user: { nickname: 'ゆう', image: null },
    },
  ],
  schedule_blocks: isNil(startsAt)
    ? []
    : [
        {
          start_at: `${startsAt}Z`,
          end_at: new Date(
            Date.parse(`${startsAt}Z`) + 4 * 3_600_000,
          ).toISOString(),
        },
      ],
  ...values,
});
type ReviewValues = Partial<
  Pick<Tables['user_reviews']['Row'], 'user_id' | 'rating' | 'spoiler_comment'>
> & {
  session?: Pick<
    Tables['game_sessions']['Row'],
    'keeper_id' | 'schedule_date' | 'scheduled_at'
  >;
};

const reviewRow = (id: string, values: ReviewValues = {}) => ({
  user_review_id: id,
  user_id: USER_ID,
  scenario_id: `scenario-${id}`,
  session_id: null,
  rating: 4,
  open_comment: `${id}の感想`,
  spoiler_comment: null,
  created_at: '2026-11-08T15:00:00',
  updated_at: '2026-11-08T15:00:00',
  scenario: { scenario_id: `scenario-${id}`, name: `${id}のシナリオ` },
  session: null,
  ...values,
});

const recruitmentRow = (id: string) => ({
  game_session_id: id,
  session_name: id,
  session_phase: 'RECRUITING',
  scenario_id: null,
  scenario: null,
  created_at: '2026-11-01T00:00:00',
  session_description: '参加者を募集しています。',
  is_beginner_friendly: false,
  max_participant_count: 4,
  remaining_seat_count: 3,
  schedule_date: null,
  schedule_phase: 'ADJUSTING',
  created_by_id: USER_ID,
  creator: { nickname: 'しおり' },
});

type DbRows = {
  user?: Partial<UserRow> | null;
  history?: ReturnType<typeof playRow>[];
  reviews?: ReturnType<typeof reviewRow>[];
  recruitments?: ReturnType<typeof recruitmentRow>[];
  /** 取得に失敗させるデータ */
  failing?: Source;
};
type Source = 'user' | 'history' | 'reviews' | 'recruitments';

const sourceOf = ({ pathname, searchParams }: URL): Source | null => {
  switch (pathname.replace('/rest/v1/', '')) {
    case 'users':
      return 'user';
    case 'user_reviews':
      return 'reviews';
    case 'game_sessions':
      return searchParams.has('profile_participant.user_id')
        ? 'history'
        : 'recruitments';
    default:
      return null;
  }
};

/** 問い合わせの等価の条件（列=eq.値）に合うか。条件が無ければ、どの値も合う */
const matches = ({ searchParams }: URL, column: string, value: string) =>
  [null, `eq.${value}`].includes(searchParams.get(column));

const mockDb = ({
  user = {},
  history = [],
  reviews = [],
  recruitments = [],
  failing,
}: DbRows = {}) => {
  const rowsOf = (url: URL) => {
    switch (sourceOf(url)) {
      case 'user':
        // 開いた URL の ID と違う利用者は返さない
        return isNil(user) ||
          url.searchParams.get('user_id') !== `eq.${USER_ID}`
          ? []
          : [{ ...userRow, ...user }];
      case 'reviews':
        return reviews.filter((row) => matches(url, 'user_id', row.user_id));
      case 'recruitments':
        return recruitments;
      case 'history': {
        const isUndecided = url.searchParams.get('schedule_date') === 'is.null';
        return history
          .filter(({ schedule_date }) => isNil(schedule_date) === isUndecided)
          .map((row) => ({
            ...row,
            participants: row.participants.filter((participant) =>
              matches(
                url,
                'participants.participant_status',
                participant.participant_status,
              ),
            ),
          }));
      }
      default:
        return [];
    }
  };
  const supabase = createSupabaseClient<Database>(
    'https://supabase.test',
    'test-key',
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input) => {
          const url = new URL(input instanceof Request ? input.url : input);
          if (!isNil(failing) && sourceOf(url) === failing)
            return Response.json({ message: 'db error' }, { status: 400 });
          const rows = rowsOf(url);
          return Response.json(rows, {
            headers: { 'content-range': `0-${rows.length}/${rows.length}` },
          });
        },
      },
    },
  );
  vi.spyOn(supabaseServer, 'createDbClient').mockResolvedValue(supabase);
  vi.spyOn(supabaseServer, 'createClient').mockResolvedValue(supabase);
};

const props = { params: Promise.resolve({ id: USER_ID }) };

type OpenOptions = DbRows & { viewerId?: string | null };

/** DB の応答と見ている人だけを決めて、利用者のページを開く。 */
const openPage = async ({ viewerId = null, ...rows }: OpenOptions = {}) => {
  mockDb(rows);
  vi.mocked(getCurrentUserId).mockResolvedValue(
    isNil(viewerId)
      ? err({ reason: 'unauthenticated', message: 'ログインが必要です' })
      : ok(viewerId),
  );
  await renderRoute(() => UserProfilePage(props), ErrorPage);
  return userEvent.setup();
};

const profile = (nickname = 'しおり') =>
  within(screen.getByRole('region', { name: nickname }));
const section = (name: string) => within(screen.getByRole('region', { name }));
const history = () => section('遊んだセッション');
const reviews = () => section('書いたレビュー');
const roleGroup = () =>
  within(history().getByRole('radiogroup', { name: '役割で絞り込む' }));
const role = (name: string) => roleGroup().getByRole('radio', { name });
const historyTitles = () =>
  history()
    .queryAllByRole('link')
    .map(
      (link) => link.querySelector('strong:not([aria-hidden])')?.textContent,
    );

const historyMonths = () =>
  history()
    .queryAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);

const setUp = () => {
  Element.prototype.scrollIntoView = vi.fn();
};
const tearDown = () => {
  vi.restoreAllMocks();
};
beforeEach(setUp);
afterEach(tearDown);
const forEachCase = createForEachCase({ setUp, tearDown });

describe('プロフィールの面', () => {
  it(
    '未ログインでも、画像・表示名・ユーザーID・自己紹介を表示し、ログインを求めない',
    {
      meta: {
        criteria: [
          'users.access.guest-can-view',
          'users.profile.identity',
          'users.a11y.avatar-alt',
          'users.url.by-internal-id',
        ],
      },
    },
    async () => {
      await openPage({ user: { image: AVATAR } });

      expect(
        profile().getByRole('heading', { level: 1, name: 'しおり' }),
      ).toBeVisible();
      expect(profile().getByText('@shiori_gm')).toBeVisible();
      expect(profile().getByText('月に2〜3卓ほど回しています。')).toBeVisible();
      const avatar = profile().getByRole('img', {
        name: 'しおりのプロフィール画像',
      });
      expect(avatar.getAttribute('src')).toContain(encodeURIComponent(AVATAR));
      expect(screen.queryByText(/ログインが必要|Discordで/)).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  );

  it(
    '「プロフィールを編集」は、本人が開いたときだけ、プロフィール設定へのリンクとして表示する',
    {
      meta: {
        criteria: [
          'users.access.edit-link-own-only',
          'users.access.edit-link-opens-settings',
        ],
      },
    },
    async () => {
      const name = 'プロフィールを編集';
      await openPage({ viewerId: USER_ID });
      expect(screen.getByRole('link', { name })).toHaveAttribute(
        'href',
        '/profile',
      );

      await forEachCase([OTHER_ID, null], async (viewerId) => {
        await openPage({ viewerId });
        expect(
          screen.getByRole('heading', { level: 1, name: 'しおり' }),
        ).toBeVisible();
        expect(screen.queryByRole('link', { name })).toBeNull();
      });
    },
  );

  it(
    '自己紹介が空か空白だけなら、まだ無いことを表示する',
    { meta: { criteria: ['users.profile.bio-empty'] } },
    () =>
      forEachCase([null, '', ' \n　'], async (bio) => {
        await openPage({ user: { bio } });
        expect(profile().getByText('自己紹介はまだありません')).toBeVisible();
      }),
  );

  it(
    '画像が無ければ、表示名の最初の1文字を表示する',
    { meta: { criteria: ['users.profile.avatar-fallback'] } },
    () =>
      forEachCase(
        [
          ['しおり', 'し'],
          ['𠮷田', '𠮷'],
        ] as const,
        async ([nickname, initial]) => {
          await openPage({ user: { nickname } });
          const avatar = profile(nickname).getByRole('img', {
            name: `${nickname}のプロフィール画像`,
          });
          expect(avatar).toHaveTextContent(new RegExp(`^${initial}$`, 'u'));
          expect(avatar.querySelector('img')).toBeNull();
        },
      ),
  );

  it(
    'プロフィール画像の読み込みに失敗すると、代替テキストを保ったまま表示名の最初の1文字を表示する',
    { meta: { criteria: ['users.profile.avatar-load-error'] } },
    async () => {
      await openPage({ user: { image: AVATAR } });

      fireEvent.error(profile().getByAltText('しおりのプロフィール画像'));

      const avatar = profile().getByRole('img', {
        name: 'しおりのプロフィール画像',
      });
      expect(avatar).toHaveTextContent(/^し$/u);
      expect(avatar.querySelector('img')).toBeNull();
      expect(profile().queryByAltText('しおりのプロフィール画像')).toBeNull();
    },
  );

  it(
    '書いたレビューの件数を表示する',
    { meta: { criteria: ['users.profile.review-count'] } },
    async () => {
      await openPage({
        reviews: [
          reviewRow('一'),
          reviewRow('二'),
          reviewRow('三'),
          reviewRow('ほかの人', { user_id: OTHER_ID }),
        ],
      });

      expect(
        profile().getByText('レビュー').parentElement?.querySelector('dd')
          ?.textContent,
      ).toBe('3');
    },
  );

  it(
    '完了したセッションが無ければ、「よく遊ぶシステム」を見出しごと出さない',
    { meta: { criteria: ['users.profile.frequent-systems-empty'] } },
    async () => {
      await openPage({
        history: [playRow('完了した卓', '2026-11-01T03:00:00', 'PLAYER')],
      });
      expect(profile().getByText('よく遊ぶシステム')).toBeVisible();

      const cancelled = playRow('中止した卓', '2026-11-01T03:00:00', 'PLAYER', {
        session_phase: 'CANCELLED',
      });
      await forEachCase([[], [cancelled]], async (rows) => {
        await openPage({ history: rows });
        expect(
          profile().getByRole('heading', { level: 1, name: 'しおり' }),
        ).toBeVisible();
        expect(profile().queryByText('よく遊ぶシステム')).toBeNull();
        expect(profile().queryByText('クトゥルフ神話TRPG')).toBeNull();
      });
    },
  );

  it(
    '登録した年月と最終ログインの日を、日本時間で表示する',
    {
      meta: {
        criteria: ['users.profile.member-since', 'users.profile.last-login'],
      },
    },
    async () => {
      // どちらも UTC では前日（前月）にあたる時刻
      await openPage();
      expect(
        profile().getByText('2026年11月から利用・最終ログイン 12月3日'),
      ).toBeVisible();
    },
  );

  it(
    '最終ログインの記録が無ければ、利用開始だけを表示する',
    { meta: { criteria: ['users.profile.last-login-none'] } },
    async () => {
      await openPage({ user: { lastlogin_at: null } });

      expect(profile().getByText('2026年11月から利用')).toBeVisible();
      expect(screen.queryByText(/最終ログイン/)).toBeNull();
    },
  );
});

describe('主催中の募集', () => {
  it(
    '募集が無ければ、無いことと件数の0を表示する',
    { meta: { criteria: ['users.recruitments.empty'] } },
    async () => {
      await openPage();

      const recruitments = section('主催中の募集');
      expect(recruitments.getByText('主催中の募集はありません')).toBeVisible();
      expect(recruitments.getByText('0')).toBeVisible();
    },
  );

  it(
    'カードは、その募集の詳細へのリンクになる',
    { meta: { criteria: ['users.recruitments.link'] } },
    async () => {
      await openPage({
        recruitments: [recruitmentRow('募集の卓'), recruitmentRow('次の卓')],
      });

      const recruitments = section('主催中の募集');
      for (const name of ['募集の卓', '次の卓'])
        expect(
          recruitments
            .getByRole('link', { name: new RegExp(name) })
            .getAttribute('href'),
        ).toBe(`/recruitments/${name}`);
    },
  );
});

describe('遊んだセッション', () => {
  it(
    '開催日時の新しい順に日本時間の年月で区切り、日時の無いものを最後に並べる',
    { meta: { criteria: ['users.history.order'] } },
    async () => {
      await openPage({
        history: [
          playRow('日時なし', null, 'PLAYER'),
          // 日本時間では12月1日
          playRow('12月の卓', '2026-11-30T15:00:00', 'PLAYER'),
          playRow('10月の卓', '2026-10-10T03:00:00', 'PLAYER'),
          playRow('11月の前半', '2026-11-03T03:00:00', 'PLAYER'),
          // 確定した日程が無く、初期の開催日時だけがある
          playRow('11月の後半', null, 'PLAYER', {
            scheduled_at: '2026-11-30T14:59:00',
          }),
        ],
      });

      expect(historyMonths()).toEqual([
        '2026年12月',
        '2026年11月',
        '2026年10月',
        '開催日未定',
      ]);
      expect(historyTitles()).toEqual([
        '12月の卓',
        '11月の後半',
        '11月の前半',
        '10月の卓',
        '日時なし',
      ]);
      expect(
        within(screen.getByRole('region', { name: '2026年11月' })).getAllByRole(
          'link',
        ),
      ).toHaveLength(2);
    },
  );

  it(
    '行に、開催日・システム・題名・参加者の顔・時間・役割・状態を表示し、中止の時間は出さない',
    { meta: { criteria: ['users.history.row'] } },
    async () => {
      await openPage({
        history: [
          playRow('GMの卓', '2026-11-03T03:00:00', 'KEEPER'),
          playRow('PLの卓', '2026-11-02T03:00:00', 'PLAYER'),
          playRow('観戦の卓', '2026-11-01T03:00:00', 'SPECTATOR', {
            session_phase: 'CANCELLED',
          }),
        ],
      });

      const row = (name: string) =>
        within(history().getByRole('link', { name: new RegExp(name) }));
      const cases = [
        ['GMの卓', '11月3日（火）', 'GM', '完了', '4時間'],
        ['PLの卓', '11月2日（月）', 'PL', '完了', '4時間'],
        ['観戦の卓', '11月1日（日）', '観戦', '中止', null],
      ] as const;
      for (const [name, date, roleLabel, phase, duration] of cases) {
        expect(row(name).getByText(date)).toBeInTheDocument();
        expect(row(name).getByText('クトゥルフ神話TRPG')).toBeVisible();
        expect(row(name).getByText(roleLabel)).toBeVisible();
        expect(row(name).getByText(phase)).toBeVisible();
        expect(
          row(name).getByRole('img', { name: '参加者 2人' }),
        ).toHaveTextContent('しみ');
        if (isNil(duration))
          expect(row(name).queryByText(/時間|分/)).toBeNull();
        else expect(row(name).getByText(duration)).toBeVisible();
      }
    },
  );

  it(
    '題名は、セッション名、シナリオ名、「無題のセッション」の順に選ぶ',
    { meta: { criteria: ['users.history.title-fallback'] } },
    async () => {
      await openPage({
        history: [
          playRow('a', '2026-11-04T03:00:00', 'PLAYER', {
            session_name: '港町の調査',
          }),
          playRow('b', '2026-11-02T03:00:00', 'PLAYER', { session_name: '' }),
          playRow('d', '2026-11-01T03:00:00', 'PLAYER', {
            session_name: '',
            scenario: null,
          }),
        ],
      });

      expect(historyTitles()).toEqual([
        '港町の調査',
        '霧に沈む街',
        '無題のセッション',
      ]);
    },
  );

  it(
    '行は、そのセッションの詳細へのリンクになる',
    { meta: { criteria: ['users.history.link'] } },
    async () => {
      await openPage({
        history: [
          playRow('一つ目', '2026-11-02T03:00:00', 'PLAYER'),
          playRow('二つ目', '2026-11-01T03:00:00', 'KEEPER'),
        ],
      });

      expect(
        history()
          .getAllByRole('link')
          .map((link) => link.getAttribute('href')),
      ).toEqual(['/sessions/一つ目', '/sessions/二つ目']);
    },
  );

  it(
    '最初は「すべて」で、GM・PL を選ぶとその役割の行だけになり、選び直すと全部に戻る',
    {
      meta: {
        criteria: [
          'users.history.role-filter',
          'users.history.role-filter-keeps-selection',
        ],
      },
    },
    async () => {
      const user = await openPage({
        history: [
          playRow('GMの卓', '2026-11-03T03:00:00', 'KEEPER'),
          playRow('PLの卓', '2026-11-02T03:00:00', 'PLAYER'),
          playRow('観戦の卓', '2026-10-01T03:00:00', 'SPECTATOR'),
        ],
      });
      const all = ['GMの卓', 'PLの卓', '観戦の卓'];
      expect(role('すべて')).toBeChecked();
      expect(historyTitles()).toEqual(all);

      for (const [name, titles, months] of [
        ['GM', ['GMの卓'], ['2026年11月']],
        ['PL', ['PLの卓'], ['2026年11月']],
        ['すべて', all, ['2026年11月', '2026年10月']],
      ] as const) {
        // 2回目は、選ばれているものをもう一度押す
        for (const _ of [1, 2]) {
          await user.click(role(name));
          expect(role(name)).toBeChecked();
          expect(roleGroup().getAllByRole('radio', { checked: true })).toEqual([
            role(name),
          ]);
          expect(historyTitles()).toEqual(titles);
          expect(historyMonths()).toEqual(months);
        }
      }
    },
  );

  // users.a11y.role-filter は結ばない。約束は「矢印キーで選べ」で、今は Enter も要る
  it('役割の切り替えは、名前の付いた単一選択のグループで、矢印キーで移り Enter で選べる', async () => {
    const user = await openPage({
      history: [
        playRow('GMの卓', '2026-11-03T03:00:00', 'KEEPER'),
        playRow('PLの卓', '2026-11-02T03:00:00', 'PLAYER'),
      ],
    });

    role('すべて').focus();
    for (const [name, title] of [
      ['GM', 'GMの卓'],
      ['PL', 'PLの卓'],
    ] as const) {
      await user.keyboard('{ArrowRight}');
      await waitFor(() => expect(role(name)).toHaveFocus());
      await user.keyboard('{Enter}');
      expect(roleGroup().getAllByRole('radio', { checked: true })).toEqual([
        role(name),
      ]);
      expect(historyTitles()).toEqual([title]);
    }
  });

  it(
    '選んでいる役割の記録が無ければ、まだ無いことを表示する',
    { meta: { criteria: ['users.history.empty'] } },
    async () => {
      const message = 'この役割で遊んだセッションはまだありません。';
      const user = await openPage({
        history: [playRow('GMの卓', '2026-11-03T03:00:00', 'KEEPER')],
      });
      expect(history().queryByText(message)).toBeNull();
      await user.click(role('PL'));
      expect(history().getByText(message)).toBeVisible();
      expect(historyTitles()).toEqual([]);

      await forEachCase(['すべて', 'GM', 'PL'], async (name) => {
        const visitor = await openPage();
        await visitor.click(role(name));
        expect(history().getByText(message)).toBeVisible();
      });
    },
  );
});

describe('書いたレビュー', () => {
  it(
    '役割は、GM だったセッションなら GM、ほかは PL とし、セッションの無いレビューには出さない',
    { meta: { criteria: ['users.reviews.role'] } },
    async () => {
      const session = { schedule_date: null, scheduled_at: null };
      await openPage({
        reviews: [
          reviewRow('一', { session: { ...session, keeper_id: USER_ID } }),
          reviewRow('二', { session: { ...session, keeper_id: OTHER_ID } }),
          reviewRow('三', { session: { ...session, keeper_id: null } }),
          reviewRow('四'),
        ],
      });

      const labels = reviews()
        .getAllByRole('article')
        .map(
          (card) =>
            within(card).getByText('11月9日').parentElement?.textContent,
        );
      expect(labels).toEqual([
        'GMとして回した・11月9日',
        'PLとして遊んだ・11月9日',
        'PLとして遊んだ・11月9日',
        '11月9日',
      ]);
    },
  );

  it(
    'シナリオ名は、そのシナリオの詳細へのリンクになり、評価は点数を含む名前で伝わる',
    {
      meta: {
        criteria: ['users.reviews.scenario-link', 'users.a11y.rating'],
      },
    },
    async () => {
      await openPage({
        reviews: [
          reviewRow('一', { rating: 4 }),
          reviewRow('二', { rating: 5 }),
        ],
      });

      for (const [name, rating] of [
        ['一', 4],
        ['二', 5],
      ] as const) {
        const link = reviews().getByRole('link', { name: `${name}のシナリオ` });
        expect(link.getAttribute('href')).toBe(`/scenarios/scenario-${name}`);
        const card = link.closest('article');
        if (isNil(card)) throw new Error('レビューのカードがありません');
        expect(
          within(card).getByRole('img', { name: `評価 ${rating} / 5` }),
        ).toBeVisible();
      }
    },
  );

  it(
    'ネタバレを含む本文は「表示する」を押すまで隠し、押すと本文へフォーカスを移す',
    {
      meta: {
        criteria: ['users.reviews.spoiler-hidden', 'users.a11y.spoiler-focus'],
      },
    },
    async () => {
      const spoiler = '犯人は灯台守です。';
      const user = await openPage({
        reviews: [reviewRow('一', { spoiler_comment: spoiler })],
      });
      expect(screen.queryByText(spoiler)).toBeNull();

      await user.click(reviews().getByRole('button', { name: '表示する' }));

      expect(reviews().getByText(spoiler)).toBeVisible();
      expect(reviews().getByText(spoiler)).toHaveFocus();
    },
  );

  it(
    'レビューが無ければ、まだ書いていないことと件数の0を表示する',
    { meta: { criteria: ['users.reviews.empty'] } },
    async () => {
      await openPage();

      expect(
        reviews().getByText('まだレビューを書いていません。'),
      ).toBeVisible();
      expect(reviews().getByText('0')).toBeVisible();
    },
  );
});

describe('目次', () => {
  it(
    '目次の項目を押すと、同じ名前の節へスクロールする',
    { meta: { criteria: ['users.toc.jump'] } },
    async () => {
      const user = await openPage();
      const names = ['主催中の募集', '遊んだセッション', '書いたレビュー'];
      const scrolled = vi.mocked(Element.prototype.scrollIntoView);
      const jump = async (nav: HTMLElement, name: string) => {
        scrolled.mockClear();
        await user.click(within(nav).getByRole('link', { name }));
        expect(scrolled.mock.contexts).toEqual([
          screen.getByRole('region', { name, hidden: true }),
        ]);
      };

      for (const name of names)
        await jump(screen.getByRole('navigation', { name: '目次' }), name);

      // スマホでは、ボタンで開いた目次から移る
      for (const name of names) {
        await user.click(screen.getByRole('button', { name: '目次' }));
        await jump(await screen.findByRole('dialog', { name: '目次' }), name);
      }
    },
  );
});

describe('題名と、開けなかったとき', () => {
  it(
    'タブの題名に表示名を入れる',
    { meta: { criteria: ['users.page.title'] } },
    async () => {
      mockDb();
      expect((await generateMetadata(props)).title).toBe(
        'しおりのプロフィール',
      );
    },
  );

  it(
    '取得の失敗では、利用者がいないときの題名にしない',
    { meta: { criteria: ['users.error.metadata-load'] } },
    async () => {
      mockDb({ user: null });
      expect((await generateMetadata(props)).title).toBe(
        'ユーザーが見つかりません',
      );

      mockDb({ failing: 'user' });
      expect((await generateMetadata(props)).title).toBeUndefined();
    },
  );

  it(
    'どのデータの取得に失敗しても、取得できなかったことと再試行のボタンを表示する',
    { meta: { criteria: ['users.page.load-error'] } },
    () =>
      forEachCase(
        ['user', 'history', 'recruitments', 'reviews'] as const,
        async (failing) => {
          await openPage({ failing });
          expect(
            screen.getByText('公開プロフィールの取得に失敗しました'),
          ).toBeVisible();
          expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
          expect(
            screen.queryByRole('heading', { level: 1, name: 'しおり' }),
          ).toBeNull();
        },
      ),
  );
});
