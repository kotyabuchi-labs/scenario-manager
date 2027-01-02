import { Suspense, useState } from 'react';
import {
  act,
  render,
  type Screen,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { scenarios as listedScenarios } from '../../_components/ScenarioListPanel/fixtures';
import {
  setFavoriteForCurrentUserAction,
  setPlayedForCurrentUserAction,
} from '../actions';
import * as adapter from '../adapter';
import {
  reviewFixture,
  reviewPageOf,
  scenarioFixture,
  videoFixture,
} from './ScenarioDetailPanel/fixtures';
import { ScenarioDetailSkeleton } from './ScenarioDetailSkeleton';
import { ScenarioDetailView } from './ScenarioDetailView';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { setupScenarioBrowse } from '@/__tests__/helpers/scenarioBrowse';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { Roles } from '@/db/enum';
import { AUTH_RETURN_TO_KEY } from '@/lib/authReturnTo';
import { getCurrentViewer } from '@/lib/currentUser';
import { err, ok, type Result } from '@/types/result';

import type { PropsWithChildren } from 'react';
import type { CurrentAppUser } from '@/db/helpers';
import type { SaveFailure } from '@/lib/saveFailureMessage';
import type {
  ReviewWithUser,
  ScenarioDetail,
  SessionWithKeeper,
  VideoLinkWithSession,
} from '../interface';

const { refresh, useAuth, signInWithOAuth } = vi.hoisted(() => ({
  refresh: vi.fn(),
  useAuth: vi.fn(),
  signInWithOAuth: vi.fn(),
}));
vi.mock('../adapter');
vi.mock('../actions');
vi.mock('@/lib/currentUser');
vi.mock('@/context', () => ({ useAuth }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/scenarios',
  useRouter: () => ({ refresh }),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signInWithOAuth } }),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const SCENARIO_ID = scenarioFixture.scenarioId;
const NOW = new Date('2026-12-07T12:00:00+09:00');
const SECTION_NAMES = [
  '概要',
  '基本情報',
  'タグ',
  'レビュー',
  '関連セッション',
  'プレイ動画',
];

type OpenOptions = {
  scenario?: Partial<ScenarioDetail>;
  isLoggedIn?: boolean;
  role?: CurrentAppUser['role'];
  isFavorite?: boolean;
  isPlayed?: boolean;
  playedCount?: number;
  sessions?: SessionWithKeeper[];
  reviews?: ReviewWithUser[];
  videos?: VideoLinkWithSession[];
};

/** DB の読み取りだけを差し替える。 */
const mockDetail = ({
  scenario = {},
  isLoggedIn = true,
  role = Roles.MEMBER.value,
  isFavorite = false,
  isPlayed = false,
  playedCount = 0,
  sessions = [],
  reviews = [reviewFixture],
  videos = [videoFixture],
}: OpenOptions = {}) => {
  const viewer = isLoggedIn ? { userId: 'viewer', role } : null;
  useAuth.mockReturnValue({
    user: viewer,
    isAuthenticated: isLoggedIn,
    isNewUser: false,
  });
  vi.mocked(getCurrentViewer).mockResolvedValue(
    isNil(viewer)
      ? err({ reason: 'unauthenticated', message: 'ログインが必要です' })
      : ok(viewer),
  );
  vi.mocked(adapter.getScenarioDetail).mockResolvedValue(
    ok({ ...scenarioFixture, ...scenario }),
  );
  vi.mocked(adapter.getScenarioReviews).mockResolvedValue(
    ok(reviewPageOf(reviews)),
  );
  vi.mocked(adapter.getOwnReview).mockResolvedValue(ok(null));
  vi.mocked(adapter.getRegistrableSessions).mockResolvedValue(ok([]));
  vi.mocked(adapter.getScenarioSessions).mockResolvedValue(ok(sessions));
  vi.mocked(adapter.getScenarioVideoLinks).mockResolvedValue(ok(videos));
  vi.mocked(adapter.getScenarioPlayedCount).mockResolvedValue(ok(playedCount));
  vi.mocked(adapter.getUserScenarioPreference).mockResolvedValue(
    ok({
      isLike: isFavorite,
      isPlayed,
      isWatched: false,
      canKeeper: false,
      hadScenario: false,
    }),
  );
};

const Providers = ({ children }: PropsWithChildren) => {
  const [QueryWrapper] = useState(() =>
    createQueryTestWrapper({ queryClient: createTestQueryClient() }),
  );
  return (
    <QueryWrapper>
      <JotaiProvider>
        <SystemMessage />
        <AuthPromptProvider>
          <Suspense>{children}</Suspense>
        </AuthPromptProvider>
      </JotaiProvider>
    </QueryWrapper>
  );
};

const renderDetail = async () => {
  const { unmount } = render(
    <Providers>
      <ScenarioDetailView id={SCENARIO_ID} />
    </Providers>,
  );
  await screen.findByRole('heading', { level: 1 });
  return { user: userEvent.setup(), unmount };
};

const openDetail = (options?: OpenOptions) => {
  mockDetail(options);
  return renderDetail();
};

/** 詳細の本文。レビューのカードも article なので、見出し（h1）のある方を返す */
const article = () => {
  const root = screen.getByRole('heading', { level: 1 }).closest('article');
  if (isNil(root)) throw new Error('詳細の本文がありません');
  return within(root);
};
const section = (name: string) =>
  within(article().getByRole('region', { name }));
const toc = () =>
  within(screen.getByRole('navigation', { name: '目次' }))
    .getAllByRole('link')
    .map(({ textContent }) => textContent);
const toggle = (name: string) => screen.getByRole('button', { name });
const focused = () => document.activeElement as HTMLElement | null;
const isPressed = (name: string) => toggle(name).getAttribute('aria-pressed');

/** 見出し（dt）に対応する値（dd）。項目が無ければ undefined */
const definitionOf = (root: Pick<Screen, 'queryAllByRole'>, label: string) =>
  root
    .queryAllByRole('term')
    .find(({ textContent }) => textContent === label)
    ?.parentElement?.querySelector('dd')?.textContent;

const preferences = [
  {
    name: 'お気に入り',
    option: 'isFavorite',
    action: vi.mocked(setFavoriteForCurrentUserAction),
    loginMessage: 'お気に入りに追加するにはログインが必要です。',
    errorMessage: 'お気に入りを保存できませんでした',
  },
  {
    name: 'プレイ済み',
    option: 'isPlayed',
    action: vi.mocked(setPlayedForCurrentUserAction),
    loginMessage: 'プレイ済みにするにはログインが必要です。',
    errorMessage: 'プレイ済みを保存できませんでした',
  },
] as const;
const [favorite, played] = preferences;

/** 応答を返すまで保存を終わらせない */
const holdSave = ({ action }: Pick<(typeof preferences)[number], 'action'>) => {
  const response = Promise.withResolvers<Result<void, SaveFailure>>();
  action.mockReturnValue(response.promise);
  return (result: Result<void, SaveFailure>) =>
    act(async () => response.resolve(result));
};

const createSession = (
  gameSessionId: string,
  schedule: { date: string; startTime?: string } | null,
  values: Partial<SessionWithKeeper> = {},
): SessionWithKeeper => ({
  gameSessionId,
  sessionName: gameSessionId,
  sessionPhase: 'RECRUITING',
  keeper: null,
  participantCount: 0,
  maxParticipantCount: null,
  schedule: isNil(schedule)
    ? null
    : { startTime: null, endTime: null, endDate: null, ...schedule },
  ...values,
});
const sessionRow = (name: string) =>
  section('関連セッション').getByRole('link', { name: new RegExp(name) });
const nextSession = () => screen.queryByRole('region', { name: '次回の開催' });

const setUp = () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  mockVisibleClientRects();
  window.sessionStorage.clear();
  for (const { action } of preferences) {
    action.mockReset().mockResolvedValue(ok(undefined));
  }
  signInWithOAuth.mockResolvedValue({ data: { url: null }, error: null });
};
const tearDown = () => {
  vi.useRealTimers();
  vi.resetAllMocks();
};
beforeEach(setUp);
afterEach(tearDown);

const forEachCase = createForEachCase({ setUp, tearDown });

describe('詳細の表示', () => {
  it(
    '未ログインでも、シナリオ名と各節の見出しを表示する',
    { meta: { criteria: ['scenarios.detail.access.guest-can-view'] } },
    async () => {
      await openDetail({ isLoggedIn: false });
      expect(
        article().getByRole('heading', { level: 1, name: '海辺の町の怪奇譚' }),
      ).toBeVisible();
      for (const name of [
        '基本情報',
        'レビュー',
        '関連セッション',
        'プレイ動画',
      ]) {
        expect(
          article().getByRole('heading', { level: 2, name }),
        ).toBeVisible();
      }
    },
  );

  it(
    '未ログインでも、レビューの件数と、投稿者名・評価・公開コメントを表示する',
    { meta: { criteria: ['scenarios.review.access.guest-can-read'] } },
    async () => {
      const second = {
        ...reviewFixture,
        userReviewId: '01K0000000000000000000REV2',
        userId: 'u2',
        rating: 3,
        openComment: '準備が少なく始めやすいです。',
        user: { ...reviewFixture.user, userId: 'u2', nickname: 'なぎ' },
      };
      await openDetail({ isLoggedIn: false, reviews: [reviewFixture, second] });

      const reviews = section('レビュー');
      expect(
        reviews.getByRole('heading', { level: 2 }).nextElementSibling,
      ).toHaveTextContent(/^2件$/);
      expect(reviews.getAllByRole('article')).toHaveLength(2);
      for (const { user, rating, openComment } of [reviewFixture, second]) {
        const card = reviews
          .getByRole('link', { name: user.nickname })
          .closest('article');
        if (isNil(card)) throw new Error('レビューのカードがありません');
        expect(
          within(card).getByRole('img', { name: `評価 ${rating} / 5` }),
        ).toBeVisible();
        expect(within(card).getByText(openComment ?? '')).toBeVisible();
      }
    },
  );

  it(
    '表示できる動画が無いと、ログインやプレイ済みかどうかによらず、まだ無いことだけを出す',
    { meta: { criteria: ['scenarios.video.list.empty'] } },
    () =>
      forEachCase(
        [
          { isLoggedIn: false },
          { isLoggedIn: true },
          { isLoggedIn: true, isPlayed: true },
        ],
        async (viewer) => {
          await openDetail({ ...viewer, videos: [] });
          const videos = section('プレイ動画');
          expect(videos.getByText('まだプレイ動画がありません')).toBeVisible();
          expect(videos.queryByRole('button')).toBeNull();
        },
      ),
  );

  it(
    '見出しにシナリオ名・システム名・作者・登録月を表示する',
    { meta: { criteria: ['scenarios.detail.display.hero'] } },
    () =>
      forEachCase(
        [
          { author: '名無しのGM', meta: '作者: 名無しのGM ・ 2027年1月 登録' },
          { author: null, meta: '2027年1月 登録' },
        ],
        async ({ author, meta }) => {
          // 日本時間では翌月になる時刻
          await openDetail({
            scenario: { author, createdAt: '2026-12-31T15:00:00Z' },
          });
          const title = article().getByRole('heading', { level: 1 });
          expect(title).toHaveTextContent(/^海辺の町の怪奇譚$/);
          const hero = title.closest('header');
          expect(hero).toHaveTextContent('クトゥルフ神話TRPG');
          expect(title.nextElementSibling?.textContent).toBe(meta);
        },
      ),
  );

  it(
    '画像があれば見出しの上に画像を、無ければシステムの色の面に印を表示する',
    { meta: { criteria: ['scenarios.detail.display.image'] } },
    async () => {
      const readMedia = () => {
        const media = article().getByRole('heading', { level: 1 }).parentElement
          ?.previousElementSibling;
        if (isNil(media)) throw new Error('見出しの上に画像の面がありません');
        return media;
      };
      const { unmount } = await openDetail();
      const image = readMedia().querySelector('img');
      expect(decodeURIComponent(image?.src ?? '')).toContain(
        '/storybook/scenario-umibe.jpg',
      );
      expect(readMedia().querySelector('svg')).toBeNull();
      unmount();

      await openDetail({ scenario: { scenarioImageUrl: null } });
      expect(readMedia().querySelector('img')).toBeNull();
      const mark = readMedia().querySelector('svg');
      expect(mark).toBeInTheDocument();
      expect(mark?.parentElement?.getAttribute('style')).toContain('245');
    },
  );

  it(
    '登録者と運営には「編集」を出し、編集の画面へ移れる',
    { meta: { criteria: ['scenarios.edit.entry.button'] } },
    () =>
      forEachCase(
        [
          { scenario: { createdById: 'viewer' } },
          { scenario: { createdById: 'other' }, role: Roles.MODERATOR.value },
          { scenario: { createdById: null }, role: Roles.MODERATOR.value },
        ],
        async (options) => {
          await openDetail(options);
          expect(article().getByRole('link', { name: '編集' })).toHaveAttribute(
            'href',
            `/scenarios/${SCENARIO_ID}/edit`,
          );
        },
      ),
  );

  it(
    '登録者でも運営でもない利用者と、未ログインの利用者には「編集」を出さない',
    { meta: { criteria: ['scenarios.edit.entry.button-hidden'] } },
    () =>
      forEachCase(
        [
          { scenario: { createdById: 'other' } },
          { scenario: { createdById: null } },
          { scenario: { createdById: null }, isLoggedIn: false },
        ],
        async (options) => {
          await openDetail(options);
          expect(
            article().getByRole('link', { name: 'このシナリオで募集する' }),
          ).toBeVisible();
          expect(article().queryByRole('link', { name: '編集' })).toBeNull();
        },
      ),
  );

  it(
    '見出しの下に数値を4つ並べる',
    { meta: { criteria: ['scenarios.detail.display.stats'] } },
    () =>
      forEachCase(
        [
          {
            label: 'そろっているとき',
            scenario: {},
            values: ['3〜4人', '4〜6時間', '4.3', '7人'],
          },
          {
            label: '片方だけ未設定のとき',
            scenario: { minPlayer: null, maxPlaytime: null },
            values: ['〜4人', '4時間〜', '4.3', '7人'],
          },
          {
            label: '未設定のとき',
            scenario: {
              minPlayer: null,
              maxPlayer: null,
              minPlaytime: null,
              maxPlaytime: null,
              avgRating: null,
            },
            values: ['—', '—', '—', '7人'],
          },
        ],
        async ({ scenario, values }) => {
          await openDetail({ scenario, playedCount: 7 });
          const list = article()
            .getByRole('heading', { level: 1 })
            .closest('header')?.nextElementSibling;
          expect(
            [...(list?.querySelectorAll('dt') ?? [])].map(
              (dt) => dt.textContent,
            ),
          ).toEqual(['プレイ人数', '想定時間', '平均評価', 'プレイ済み']);
          expect(
            [...(list?.querySelectorAll('dd') ?? [])].map(
              (dd) => dd.textContent,
            ),
          ).toEqual(values);
        },
      ),
  );

  it(
    '長い説明文も、概要の節に全文を表示する',
    { meta: { criteria: ['scenarios.detail.display.overview'] } },
    async () => {
      const description = Array.from(
        { length: 40 },
        (_, index) => `${index + 1}行目の説明。`,
      ).join('\n');
      await openDetail({ scenario: { description } });
      const text = section('概要').getByText(/40行目の説明/);
      expect(text.textContent).toBe(description);
      // 行数や高さで切る指定が無い
      expect(text.className).not.toMatch(/(^|\s)(lc_|h_|max-h_|ov_|truncate)/);
      expect(
        section('概要').queryByRole('button', { name: /続き|もっと/ }),
      ).toBeNull();
      expect(toc()).toContain('概要');
    },
  );

  it(
    '説明文が無い・空白だけなら、概要の節も目次の項目も出さない',
    { meta: { criteria: ['scenarios.detail.display.overview'] } },
    () =>
      forEachCase([null, '', ' \n　'], async (description) => {
        await openDetail({ scenario: { description } });
        expect(article().queryByRole('region', { name: '概要' })).toBeNull();
        expect(toc()).toEqual(SECTION_NAMES.filter((name) => name !== '概要'));
      }),
  );

  it(
    '基本情報にシステム・ハンドアウト・登録日・作者を表示する',
    { meta: { criteria: ['scenarios.detail.display.basic-info'] } },
    () =>
      forEachCase(
        [
          ['NONE', 'HOなし'],
          ['PUBLIC', '公開HO'],
          ['SECRET', '秘匿HO'],
        ] as const,
        async ([handoutType, text]) => {
          await openDetail({
            scenario: { handoutType, createdAt: '2026-12-31T15:00:00Z' },
          });
          const info = section('基本情報');
          expect(definitionOf(info, 'システム')).toBe('クトゥルフ神話TRPG');
          expect(definitionOf(info, 'ハンドアウト')).toBe(text);
          expect(definitionOf(info, '登録日')).toBe('2027年1月1日');
          expect(info.getByText('2027年1月1日')).toHaveAttribute(
            'dateTime',
            '2026-12-31T15:00:00Z',
          );
          expect(definitionOf(info, '作者')).toBe('名無しのGM');
        },
      ),
  );

  it(
    '作者が空白なら、基本情報に作者を出さない',
    { meta: { criteria: ['scenarios.detail.display.basic-info'] } },
    () =>
      forEachCase([null, '', ' 　'], async (author) => {
        await openDetail({ scenario: { author } });
        expect(definitionOf(section('基本情報'), '作者')).toBeUndefined();
        expect(definitionOf(section('基本情報'), 'システム')).toBeDefined();
      }),
  );

  it(
    '配布 URL は、サイト名のリンクと操作欄のボタンから別タブで開ける',
    {
      meta: {
        criteria: [
          'scenarios.detail.display.distribution',
          'scenarios.detail.display.distribution-action',
          'scenarios.detail.a11y.external-links',
        ],
      },
    },
    () =>
      forEachCase(
        [
          ['https://booth.pm/ja/items/1', 'BOOTH'],
          ['https://umibe.booth.pm/items/1', 'BOOTH'],
          ['https://talto.cc/projects/umibe', 'TALTO'],
          ['http://example.com/umibe', '外部サイト'],
          ['https://notbooth.pm/items/1', '外部サイト'],
        ] as const,
        async ([distributeUrl, label]) => {
          await openDetail({ scenario: { distributeUrl } });
          expect(definitionOf(section('基本情報'), '配布')).toBe(label);
          const links = [
            section('基本情報').getByRole('link', {
              name: `${label}（別タブで開く）`,
            }),
            article().getByRole('link', { name: '配布ページを開く' }),
          ];
          for (const link of links) {
            expect(link).toHaveAttribute('href', distributeUrl);
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'noopener noreferrer');
          }
        },
      ),
  );

  it(
    '配布 URL が無い・http と https 以外なら、配布の項目もボタンも出さない',
    {
      meta: {
        criteria: [
          'scenarios.detail.display.distribution',
          'scenarios.detail.display.distribution-action',
        ],
      },
    },
    () =>
      forEachCase(
        [null, 'ftp://example.com/umibe', 'javascript:alert(1)'],
        async (distributeUrl) => {
          await openDetail({ scenario: { distributeUrl } });
          expect(definitionOf(section('基本情報'), '配布')).toBeUndefined();
          expect(
            article().queryByRole('link', { name: /配布|別タブ/ }),
          ).toBeNull();
        },
      ),
  );

  it(
    'タグがあればタグの節に並べ、目次には全部の節を順に並べる',
    {
      meta: {
        criteria: [
          'scenarios.detail.display.tags',
          'scenarios.detail.display.toc',
        ],
      },
    },
    async () => {
      const [tag] = scenarioFixture.tags;
      if (isNil(tag)) throw new Error('タグの fixture がありません');
      await openDetail({
        scenario: { tags: [tag, { ...tag, tagId: 't2', name: 'ホラー' }] },
      });
      expect(
        section('タグ')
          .getAllByRole('listitem')
          .map(({ textContent }) => textContent),
      ).toEqual(['クローズド', 'ホラー']);
      expect(toc()).toEqual(SECTION_NAMES);
      expect(
        article()
          .getAllByRole('heading', { level: 2 })
          .map(({ textContent }) => textContent),
      ).toEqual(SECTION_NAMES);
    },
  );

  it(
    'タグが無ければ、タグの節も目次の項目も出さない',
    {
      meta: {
        criteria: [
          'scenarios.detail.display.tags',
          'scenarios.detail.display.toc',
        ],
      },
    },
    async () => {
      await openDetail({ scenario: { tags: [] } });
      expect(article().queryByRole('region', { name: 'タグ' })).toBeNull();
      expect(toc()).toEqual(SECTION_NAMES.filter((name) => name !== 'タグ'));
    },
  );

  it(
    '読み込んでいる間は状態を1回だけ伝え、骨組みは読み上げない',
    { meta: { criteria: ['scenarios.detail.a11y.loading'] } },
    () => {
      render(<ScenarioDetailSkeleton />);
      const status = screen.getByRole('status', {
        name: 'シナリオの詳細を読み込み中',
      });
      expect(status).not.toHaveAttribute('aria-busy');
      expect(screen.getAllByRole('status', { hidden: true })).toEqual([status]);
      expect(
        within(status).getByRole('article', { hidden: true }),
      ).toBeInTheDocument();
      expect(within(status).queryByRole('article')).toBeNull();
    },
  );
});

describe('お気に入りとプレイ済み', () => {
  it(
    'お気に入りのボタンを押すと、応答を待たずに選択状態が変わる',
    {
      meta: {
        criteria: [
          'scenarios.detail.favorite.add',
          'scenarios.detail.favorite.remove',
          'scenarios.detail.favorite.immediate',
        ],
      },
    },
    () =>
      forEachCase(
        [
          { ...favorite, next: true },
          { ...favorite, next: false },
        ],
        async ({ next }) => {
          const respond = holdSave(favorite);
          const { user } = await openDetail({ isFavorite: !next });
          expect(isPressed('お気に入り')).toBe(String(!next));
          await user.click(toggle('お気に入り'));
          expect(isPressed('お気に入り')).toBe(String(next));
          expect(favorite.action).toHaveBeenCalledExactlyOnceWith(
            SCENARIO_ID,
            next,
          );
          await respond(ok(undefined));
        },
      ),
  );

  it(
    'プレイ済みのボタンを押すと、応答を待たずに選択状態が変わる',
    {
      meta: {
        criteria: [
          'scenarios.detail.played.toggle',
          'scenarios.detail.played.immediate',
        ],
      },
    },
    () =>
      forEachCase([true, false], async (next) => {
        const respond = holdSave(played);
        const { user } = await openDetail({ isPlayed: !next });
        expect(isPressed('プレイ済み')).toBe(String(!next));
        await user.click(toggle('プレイ済み'));
        expect(isPressed('プレイ済み')).toBe(String(next));
        expect(played.action).toHaveBeenCalledExactlyOnceWith(
          SCENARIO_ID,
          next,
        );
        await respond(ok(undefined));
      }),
  );

  it(
    'お気に入りとプレイ済みは、保存中もフォーカスを残し、もう一度押しても送らない',
    {
      meta: {
        criteria: [
          'scenarios.detail.favorite.no-double-submit',
          'scenarios.detail.played.no-double-submit',
          'scenarios.detail.a11y.pending-keeps-focus',
        ],
      },
    },
    () =>
      forEachCase(preferences, async (preference) => {
        refresh.mockClear();
        const { name, action } = preference;
        const respond = holdSave(preference);
        const { user } = await openDetail();
        await user.click(toggle(name));
        expect(toggle(name)).toHaveAttribute('aria-disabled', 'true');
        expect(toggle(name)).toHaveAttribute('aria-busy', 'true');
        expect(toggle(name)).toHaveFocus();
        await user.click(toggle(name));
        await user.keyboard('{Enter}');
        expect(action).toHaveBeenCalledTimes(1);
        expect(isPressed(name)).toBe('true');
        expect(toggle(name)).toHaveFocus();
        await respond(ok(undefined));
        // 保存した状態を、サーバーから取り直す
        expect(refresh).toHaveBeenCalledOnce();
        expect(toggle(name)).toHaveAttribute('aria-disabled', 'false');
        expect(toggle(name)).toHaveAttribute('aria-busy', 'false');
      }),
  );

  it(
    'ボタンの名前は選択状態で変わらず、選択済みかどうかは aria-pressed で伝える',
    { meta: { criteria: ['scenarios.detail.a11y.toggle-pressed'] } },
    () =>
      forEachCase([true, false], async (value) => {
        await openDetail({ isFavorite: value, isPlayed: value });
        for (const name of ['お気に入り', 'プレイ済み']) {
          expect(toggle(name)).toHaveAccessibleName(name);
          expect(toggle(name)).toHaveAttribute('aria-pressed', String(value));
        }
      }),
  );

  it(
    'お気に入りとプレイ済みの保存に失敗すると、押す前に戻して画面上部で知らせ、もう一度押せる',
    {
      meta: {
        criteria: [
          'scenarios.detail.error.favorite-failure-reverts',
          'scenarios.detail.error.played-failure-reverts',
          'scenarios.detail.a11y.error-announced',
        ],
      },
    },
    () =>
      forEachCase(
        preferences.flatMap((preference) =>
          [true, false].map((initial) => ({ ...preference, initial })),
        ),
        async ({ name, option, action, errorMessage, initial }) => {
          action.mockResolvedValueOnce(err({ message: errorMessage }));
          const { user } = await openDetail({ [option]: initial });
          expect(screen.queryByText(errorMessage)).toBeNull();
          await user.click(toggle(name));
          const message = await screen.findByText(errorMessage);
          expect(message).toBeVisible();
          expect(message.closest('[aria-live="polite"]')).toBeInTheDocument();
          await waitFor(() => expect(isPressed(name)).toBe(String(initial)));

          const respond = holdSave({ action });
          await user.click(toggle(name));
          expect(action).toHaveBeenCalledTimes(2);
          expect(isPressed(name)).toBe(String(!initial));
          await respond(ok(undefined));
        },
      ),
  );

  it(
    '詳細でお気に入りを切り替えると、一覧の同じシナリオのカードも同じ状態になる',
    { meta: { criteria: ['scenarios.detail.favorite.list-follows'] } },
    () =>
      forEachCase([true, false], async (next) => {
        const [listed, other] = listedScenarios;
        if (isNil(listed) || isNil(other))
          throw new Error('一覧の fixture が不足');
        let saved = !next;
        favorite.action.mockImplementation(async (_, value) => {
          saved = value;
          return ok(undefined);
        });
        mockDetail({
          scenario: { name: '詳細で開いたシナリオ' },
          isFavorite: !next,
        });
        const { user } = setupScenarioBrowse({
          select: () => [
            { ...listed, scenarioId: SCENARIO_ID, isFavorite: saved },
            { ...other, isFavorite: !next },
          ],
          beside: <ScenarioDetailView id={SCENARIO_ID} />,
        });
        const card = (name: string) =>
          screen.findByRole('button', { name: `「${name}」をお気に入り` });
        expect(await card(listed.name)).toHaveAttribute(
          'aria-pressed',
          String(!next),
        );
        await user.click(toggle('お気に入り'));
        await waitFor(async () =>
          expect(await card(listed.name)).toHaveAttribute(
            'aria-pressed',
            String(next),
          ),
        );
        expect(await card(other.name)).toHaveAttribute(
          'aria-pressed',
          String(!next),
        );
      }),
  );

  it('自分の記録が無ければ、お気に入りとプレイ済みを選択済みにせず、人数だけを表示する', () =>
    forEachCase(
      [
        { viewer: 'ログイン済み', isLoggedIn: true },
        { viewer: '未ログイン', isLoggedIn: false },
      ],
      async ({ isLoggedIn }) => {
        mockDetail({ isLoggedIn, playedCount: 3 });
        const others = { isLike: true, isPlayed: true };
        vi.mocked(adapter.getUserScenarioPreference).mockImplementation(
          async (_, userId) =>
            ok(
              userId === 'viewer'
                ? null
                : {
                    ...others,
                    isWatched: true,
                    canKeeper: true,
                    hadScenario: true,
                  },
            ),
        );
        await renderDetail();
        expect(isPressed('お気に入り')).toBe('false');
        expect(isPressed('プレイ済み')).toBe('false');
        expect(definitionOf(article(), 'プレイ済み')).toBe('3人');
      },
    ));
});

describe('ログインの案内と募集', () => {
  const dialog = () =>
    screen.findByRole('dialog', { name: 'ログイン / 新規登録' });

  it(
    '未ログインでお気に入り・プレイ済みを押すと、理由とログインの案内を開き、選択状態は変えない',
    {
      meta: {
        criteria: [
          'scenarios.detail.access.guest-favorite-prompts-login',
          'scenarios.detail.access.guest-played-prompts-login',
        ],
      },
    },
    () =>
      forEachCase(preferences, async ({ name, action, loginMessage }) => {
        const { user } = await openDetail({ isLoggedIn: false });
        const button = toggle(name);
        await user.click(button);
        expect(within(await dialog()).getByText(loginMessage)).toBeVisible();
        expect(
          within(await dialog()).getByRole('button', {
            name: 'Discordで続ける',
          }),
        ).toBeVisible();
        expect(button).toHaveAttribute('aria-pressed', 'false');
        expect(action).not.toHaveBeenCalled();
      }),
  );

  it(
    'お気に入り・プレイ済み・募集から開いた案内は、フォーカスを中に留め、Escape で閉じると元のボタンに戻す',
    { meta: { criteria: ['scenarios.detail.a11y.login-dialog'] } },
    () =>
      forEachCase(
        ['お気に入り', 'プレイ済み', 'このシナリオで募集する'],
        async (name) => {
          const { user } = await openDetail({ isLoggedIn: false });
          const opener = article().getByRole(
            name === 'このシナリオで募集する' ? 'link' : 'button',
            { name },
          );
          await user.click(opener);
          const opened = await dialog();
          // jsdom では Tab が「閉じる」を飛ばす（ブラウザーでは届く）ので、それ以外の全部に届くことを確かめる
          const controls = [
            ...within(opened).getAllByRole('link'),
            within(opened).getByRole('button', { name: 'Discordで続ける' }),
            within(opened).getByRole('button', { name: 'Googleで続ける' }),
          ];
          await waitFor(() => expect(opened).toContainElement(focused()));
          const visited = new Set<Element | null>();
          for (let index = 0; index <= controls.length; index += 1) {
            await user.tab();
            expect(opened).toContainElement(focused());
            visited.add(document.activeElement);
          }
          expect(visited).toEqual(new Set(controls));
          await user.tab({ shift: true });
          expect(opened).toContainElement(focused());

          await user.keyboard('{Escape}');
          await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
          await waitFor(() => expect(opener).toHaveFocus());
        },
      ),
  );

  it(
    '未ログインで募集を押すと、移動せずに案内を開き、ログイン後はこのシナリオの募集の作成へ戻す',
    {
      meta: {
        criteria: ['scenarios.detail.access.guest-recruit-prompts-login'],
      },
    },
    async () => {
      const { user } = await openDetail({ isLoggedIn: false });
      const link = article().getByRole('link', {
        name: 'このシナリオで募集する',
      });
      const clicked = vi.fn<(event: MouseEvent) => void>();
      window.addEventListener('click', clicked, { once: true });
      await user.click(link);
      expect(clicked.mock.lastCall?.[0].defaultPrevented).toBe(true);
      const opened = within(await dialog());
      expect(
        opened.getByText('セッションを作成するにはログインが必要です。'),
      ).toBeVisible();
      await user.click(opened.getByRole('button', { name: 'Discordで続ける' }));
      expect(window.sessionStorage.getItem(AUTH_RETURN_TO_KEY)).toBe(
        `/sessions/new?scenarioId=${SCENARIO_ID}`,
      );
      expect(signInWithOAuth).toHaveBeenCalledTimes(1);
    },
  );
});

describe('関連セッションと次回の開催', () => {
  const rowNames = () =>
    section('関連セッション')
      .getAllByRole('listitem')
      .map((row) => /(?:今後|未定|過去)[A-E]/.exec(row.textContent ?? '')?.[0]);

  it(
    '今後（近い順）・日程が無い未完了・過去（新しい順）の順に、最大10件を並べる',
    { meta: { criteria: ['scenarios.detail.sessions.order'] } },
    async () => {
      const completed = { sessionPhase: 'COMPLETED' } as const;
      await openDetail({
        sessions: [
          createSession('過去D', { date: '2026-11-01' }, completed),
          createSession('過去E', { date: '2026-10-01' }, completed),
          createSession('未定A', null, { sessionPhase: 'PREPARATION' }),
          createSession('今後C', { date: '2027-01-10' }),
          createSession('過去A', { date: '2026-12-07', startTime: '11:59' }),
          createSession('今後A', { date: '2026-12-07', startTime: '21:00' }),
          createSession('過去C', { date: '2026-12-01' }, completed),
          createSession('今後D', { date: '2027-02-01' }),
          createSession('過去B', { date: '2026-12-06' }),
          createSession('今後B', { date: '2026-12-08', startTime: '09:00' }),
          createSession('未定B', null),
        ],
      });
      const names = rowNames();
      expect(names).toHaveLength(10);
      expect(names.slice(0, 4)).toEqual(['今後A', '今後B', '今後C', '今後D']);
      expect(new Set(names.slice(4, 6))).toEqual(new Set(['未定A', '未定B']));
      expect(names.slice(6)).toEqual(['過去A', '過去B', '過去C', '過去D']);
    },
  );

  it(
    '今後の日程かどうかの境目',
    { meta: { criteria: ['scenarios.detail.sessions.upcoming-boundary'] } },
    () =>
      forEachCase(
        [
          {
            label: '開始時刻ちょうど',
            now: '2026-12-07T20:00:00.000+09:00',
            schedule: { date: '2026-12-07', startTime: '20:00' },
            isUpcoming: true,
          },
          {
            label: '開始時刻の直後',
            now: '2026-12-07T20:00:00.001+09:00',
            schedule: { date: '2026-12-07', startTime: '20:00' },
            isUpcoming: false,
          },
          {
            label: '日付だけで、その日の終わり',
            now: '2026-12-07T23:59:59.999+09:00',
            schedule: { date: '2026-12-07' },
            isUpcoming: true,
          },
          {
            label: '日付だけで、翌日になった',
            now: '2026-12-08T00:00:00.000+09:00',
            schedule: { date: '2026-12-07' },
            isUpcoming: false,
          },
          {
            label: '先の日付の完了',
            now: '2026-12-07T12:00:00.000+09:00',
            schedule: { date: '2026-12-20' },
            phase: 'COMPLETED',
            isUpcoming: false,
          },
        ] as const,
        async ({
          now,
          schedule,
          phase = 'RECRUITING' as const,
          isUpcoming,
        }) => {
          vi.setSystemTime(new Date(now));
          await openDetail({
            sessions: [
              createSession('対象の卓', schedule, { sessionPhase: phase }),
            ],
          });
          expect(sessionRow('対象の卓')).toHaveAccessibleName(
            isUpcoming ? /開催予定/ : /^日程/,
          );
          expect(nextSession() !== null).toBe(isUpcoming);
        },
      ),
  );

  it(
    '中止のセッションは、先の日付でも今後の日程にも関連セッションにもしない',
    { meta: { criteria: ['scenarios.detail.sessions.upcoming-boundary'] } },
    async () => {
      await openDetail({
        sessions: [
          createSession(
            '中止の卓',
            { date: '2026-12-20' },
            { sessionPhase: 'CANCELLED' },
          ),
        ],
      });
      expect(nextSession()).toBeNull();
      expect(screen.queryByText('中止の卓')).toBeNull();
    },
  );

  it(
    '各行に日付・名前・GM・フェーズを出し、今後は開始時刻、それ以外は参加人数を添える',
    { meta: { criteria: ['scenarios.detail.sessions.row'] } },
    async () => {
      const keeper = { userId: 'gm', nickname: 'もふもふ', image: null };
      await openDetail({
        sessions: [
          createSession(
            '次の卓',
            { date: '2026-12-15', startTime: '20:00' },
            { keeper, participantCount: 2 },
          ),
          createSession('調整中の卓', null, {
            keeper,
            participantCount: 1,
            sessionPhase: 'PREPARATION',
          }),
          createSession(
            '終わった卓',
            { date: '2026-05-19', startTime: '06:00' },
            { keeper, participantCount: 4, sessionPhase: 'COMPLETED' },
          ),
        ],
      });
      const rows = [
        ['次の卓', '12月15日', 'GM: もふもふ ・ 20:00〜', '募集中'],
        ['調整中の卓', '日程未定', 'GM: もふもふ ・ 1人参加', '準備中'],
        ['終わった卓', '5月19日', 'GM: もふもふ ・ 4人参加', '完了'],
      ] as const;
      for (const [name, date, meta, phase] of rows) {
        const row = sessionRow(name);
        expect(row).toHaveAttribute('href', `/sessions/${name}`);
        expect(row).toHaveTextContent(date);
        expect(within(row).getByText(meta)).toBeVisible();
        expect(within(row).getByText(phase)).toBeVisible();
      }
    },
  );

  it(
    '関連セッションが無ければ、このシナリオを指定した募集の作成へ案内する',
    { meta: { criteria: ['scenarios.detail.sessions.none'] } },
    async () => {
      await openDetail();
      const sessions = section('関連セッション');
      expect(
        sessions.getByText('関連セッションはまだありません'),
      ).toBeVisible();
      expect(sessions.getByRole('link')).toHaveAttribute(
        'href',
        `/sessions/new?scenarioId=${SCENARIO_ID}`,
      );
      expect(sessions.queryByRole('list')).toBeNull();
    },
  );

  it(
    '次回の開催に、開始がいちばん近いセッションの日時・名前・人数を出す',
    { meta: { criteria: ['scenarios.detail.sessions.next'] } },
    () =>
      forEachCase(
        [
          { maxParticipantCount: 5, count: '2 / 5人' },
          { maxParticipantCount: null, count: '2人' },
        ],
        async ({ maxParticipantCount, count }) => {
          await openDetail({
            sessions: [
              createSession('先の卓', {
                date: '2026-12-20',
                startTime: '10:00',
              }),
              createSession('過ぎた卓', { date: '2026-12-01' }),
              createSession(
                '近い卓',
                { date: '2026-12-15', startTime: '20:00' },
                { participantCount: 2, maxParticipantCount },
              ),
            ],
          });
          const region = nextSession();
          if (isNil(region)) throw new Error('次回の開催がありません');
          const next = within(region);
          expect(next.getByText('20:00')).toBeVisible();
          expect(next.getByText(/12月15日/)).toBeVisible();
          expect(next.getByRole('link')).toHaveTextContent('近い卓');
          expect(next.getByRole('link')).toHaveAttribute(
            'href',
            '/sessions/近い卓',
          );
          expect(definitionOf(next, '参加者')).toBe(count);
        },
      ),
  );

  it(
    '今後の日程が無ければ、次回の開催を出さない',
    { meta: { criteria: ['scenarios.detail.sessions.next'] } },
    async () => {
      await openDetail({
        sessions: [
          createSession('過ぎた卓', { date: '2026-12-01' }),
          createSession('調整中の卓', null),
        ],
      });
      expect(sessionRow('調整中の卓')).toBeVisible();
      expect(nextSession()).toBeNull();
    },
  );
});

describe('節ごとの読み込みの失敗', () => {
  const failure = err(new Error('db'));
  /** 1つの読み取りだけを失敗させて、詳細を開く。 */
  const openWithFailure = async (
    target:
      | 'getScenarioReviews'
      | 'getScenarioSessions'
      | 'getScenarioVideoLinks'
      | 'getScenarioPlayedCount'
      | 'getUserScenarioPreference',
  ) => {
    mockDetail({
      playedCount: 3,
      sessions: [createSession('近い卓', { date: '2026-12-15' })],
    });
    vi.mocked(adapter[target]).mockResolvedValue(failure);
    await renderDetail();
  };
  const failedNotices = () => screen.queryAllByText(/を読み込めませんでした$/);

  it(
    '関連セッションを読み込めないと、その節だけに読み込めなかったことを出し、作成の案内も次回の開催も出さない',
    {
      meta: { criteria: ['scenarios.detail.error.sessions-load-failed-named'] },
    },
    async () => {
      await openWithFailure('getScenarioSessions');
      const sessions = section('関連セッション');
      expect(
        sessions.getByText('関連セッションを読み込めませんでした'),
      ).toBeVisible();
      expect(sessions.queryByRole('link')).toBeNull();
      expect(nextSession()).toBeNull();
      expect(failedNotices()).toHaveLength(1);
      expect(section('レビュー').getAllByRole('article')).toHaveLength(1);
    },
  );

  it(
    'レビューを読み込めないと、その節だけに読み込めなかったことを出し、件数も0件の案内も出さない',
    { meta: { criteria: ['scenarios.review.list.load-failed-named'] } },
    async () => {
      await openWithFailure('getScenarioReviews');
      const reviews = section('レビュー');
      expect(reviews.getByText('レビューを読み込めませんでした')).toBeVisible();
      expect(reviews.queryByText(/件$/)).toBeNull();
      expect(reviews.queryByText(/まだレビューがありません/)).toBeNull();
      expect(reviews.getAllByRole('button')).toEqual([
        reviews.getByRole('button', { name: '再試行' }),
      ]);
      expect(failedNotices()).toHaveLength(1);
    },
  );

  it(
    'プレイ動画を読み込めないと、その節だけに読み込めなかったことを出し、0件の案内を出さない',
    { meta: { criteria: ['scenarios.video.list.load-failed-named'] } },
    async () => {
      await openWithFailure('getScenarioVideoLinks');
      const videos = section('プレイ動画');
      expect(
        videos.getByText('プレイ動画を読み込めませんでした'),
      ).toBeVisible();
      expect(videos.queryByText('まだプレイ動画がありません')).toBeNull();
      expect(failedNotices()).toHaveLength(1);
    },
  );

  it(
    '読み込めなかった節の「再試行」を押すと、サーバーから読み直す',
    {
      meta: {
        criteria: ['scenarios.detail.error.section-retry'],
        commonEvidence: ['scenario-detail-section-retry'],
      },
    },
    () =>
      forEachCase(
        [
          { target: 'getScenarioSessions', name: '関連セッション' },
          { target: 'getScenarioReviews', name: 'レビュー' },
          { target: 'getScenarioVideoLinks', name: 'プレイ動画' },
        ] as const,
        async ({ target, name }) => {
          refresh.mockClear();
          await openWithFailure(target);
          const retry = section(name).getByRole('button', { name: '再試行' });
          expect(retry).toHaveAccessibleDescription(
            `${name}を読み込めませんでした`,
          );
          await userEvent.click(retry);
          expect(refresh).toHaveBeenCalledOnce();
        },
      ),
  );

  it(
    'プレイ済みの人数を読み込めないと、0人ではなく「—」を出す',
    { meta: { criteria: ['scenarios.detail.error.played-count-load-failed'] } },
    async () => {
      await openWithFailure('getScenarioPlayedCount');
      expect(definitionOf(article(), 'プレイ済み')).toBe('—');
      expect(failedNotices()).toEqual([]);
    },
  );

  it(
    '自分の記録を読み込めないと、お気に入りとプレイ済みのボタンの代わりに読み込めなかったことを出す',
    { meta: { criteria: ['scenarios.detail.error.preference-load-failed'] } },
    async () => {
      await openWithFailure('getUserScenarioPreference');
      expect(
        article().getByText('お気に入りとプレイ済みを読み込めませんでした'),
      ).toBeVisible();
      expect(screen.queryByRole('button', { name: 'お気に入り' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'プレイ済み' })).toBeNull();
      expect(definitionOf(article(), 'プレイ済み')).toBe('3人');
      expect(
        article().getByRole('link', { name: 'このシナリオで募集する' }),
      ).toBeVisible();
    },
  );
});
