import { Fragment } from 'react';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  approveApplicationAction,
  rejectAllApplicationsAction,
  rejectApplicationAction,
} from '../actions';
import { getApplicationSessionSummary, getApplications } from '../adapter';
import ApplicationsPage from '../page';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import { renderRoute } from '@/__tests__/helpers/renderRoute';
import {
  applicant,
  CREATOR_ID,
  gm,
  holdResponse,
  player,
} from '@/__tests__/helpers/sessionDetail';
import SessionsErrorPage from '@/app/(main)/sessions/error';
import { isSessionManager } from '@/app/(main)/sessions/participantAdapter';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getPageViewerId } from '@/lib/pageViewerId';
import { err, ok } from '@/types/result';

import type { UrlUpdateEvent } from 'nuqs/adapters/testing';
import type { ComponentType, PropsWithChildren } from 'react';
import type {
  ApplicationSessionSummary,
  ApplicationWithUser,
} from '../interface';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), refresh }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/context', () => ({
  useAuth: () => ({
    user: { userId: 'id-主催者' },
    isAuthenticated: true,
    isNewUser: false,
  }),
}));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
vi.mock('../actions', () => ({
  approveApplicationAction: vi.fn(),
  rejectApplicationAction: vi.fn(),
  rejectAllApplicationsAction: vi.fn(),
}));
vi.mock('../adapter', () => ({
  getApplications: vi.fn(),
  getApplicationSessionSummary: vi.fn(),
}));
vi.mock('@/app/(main)/sessions/participantAdapter', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/app/(main)/sessions/participantAdapter')
  >()),
  isSessionManager: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));

vi.setConfig({ testTimeout: 15_000 });

// 詳細へ戻る先を組み立てるため、モックの ID ではなく正しい形の ID を使う
const id = '01JSXSXN000000000000000001';
const FAILED = '保存に失敗しました';

const summary: ApplicationSessionSummary = {
  sessionName: '深淵の呼び声',
  sessionPhase: 'RECRUITING',
  scheduleDate: null,
  maxParticipantCount: 4,
  remainingSeatCount: 2,
  keeper: null,
  scheduleTimeBlocks: [],
};

const createApplication = (
  nickname: string,
  userName: string,
  appliedAt: string,
  overrides: Partial<ApplicationWithUser> = {},
) =>
  ({
    sessionId: id,
    userId: `id-${userName}`,
    participantType: 'PLAYER',
    participantStatus: 'PENDING',
    applicationMessage: null,
    appliedAt,
    approvedAt: null,
    ...overrides,
    user: {
      userId: `id-${userName}`,
      userName,
      nickname,
      image: null,
      bio: null,
    },
  }) satisfies ApplicationWithUser;

// 申請日時の順・表示名の順・ユーザー名の順が、どれも互いに違うように並べる
const kasumi = createApplication('かすみ', 'zoe', '2026-03-01T10:00:00Z', {
  applicationMessage: '初めてですが参加したいです',
});
const aoi = createApplication('あおい', 'mint', '2026-03-02T13:03:00Z', {
  participantType: 'SPECTATOR',
});
const sakura = createApplication('さくら', 'amber', '2026-03-03T10:00:00Z');
const confirmed = createApplication(
  'たくみ',
  'takumi',
  '2026-03-04T10:00:00Z',
  { participantStatus: 'CONFIRMED' },
);
const watcher = createApplication('なぎさ', 'nagisa', '2026-02-28T10:00:00Z', {
  participantType: 'SPECTATOR',
  participantStatus: 'CONFIRMED',
});
const allApplications = [watcher, kasumi, aoi, sakura, confirmed];

const newKeeper = createApplication(
  'つばさ',
  'tsubasa',
  '2026-03-05T10:00:00Z',
  {
    participantType: 'KEEPER',
  },
);
const currentKeeper = {
  userId: gm.userId,
  userName: 'gm-user',
  nickname: 'はるか',
};

type OpenOptions = {
  viewerId?: string | null;
  applications?: ApplicationWithUser[];
  overrides?: Partial<ApplicationSessionSummary>;
  searchParams?: string;
  /** ログインの案内など、アプリの外枠が置く部品で画面を包む */
  Wrapper?: ComponentType<PropsWithChildren>;
};

/** 参加申請の管理画面を、DB からの取得だけを差し替えて開く。もう一度呼ぶと開き直す。 */
const open = async ({
  viewerId = CREATOR_ID,
  applications = allApplications,
  overrides = {},
  searchParams = '',
  Wrapper = Fragment,
}: OpenOptions = {}) => {
  cleanup();
  vi.mocked(getPageViewerId).mockResolvedValue(viewerId);
  vi.mocked(getApplications).mockResolvedValue(ok(applications));
  vi.mocked(getApplicationSessionSummary).mockResolvedValue(
    ok({ ...summary, ...overrides }),
  );
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
  const load = async () => (
    <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
      <Wrapper>
        {await ApplicationsPage({ params: Promise.resolve({ id }) })}
      </Wrapper>
    </NuqsTestingAdapter>
  );
  const { rerender } = await renderRoute(load, SessionsErrorPage);
  return {
    onUrlUpdate,
    /** 保存したあとにサーバーから届く、新しい一覧に替える。 */
    refresh: async (
      saved: ApplicationWithUser[],
      remainingSeatCount = summary.remainingSeatCount,
    ) => {
      vi.mocked(getApplications).mockResolvedValue(ok(saved));
      vi.mocked(getApplicationSessionSummary).mockResolvedValue(
        ok({ ...summary, ...overrides, remainingSeatCount }),
      );
      const page = await load();
      act(() => rerender(page));
    },
  };
};

const list = () => within(screen.getByRole('region', { name: '参加申請' }));
const heading = () =>
  screen.getByRole('heading', { level: 1, name: '参加申請' });
const names = () =>
  list()
    .queryAllByRole('article')
    .map((card: HTMLElement) =>
      card.getAttribute('aria-label')?.replace('さんの申請', ''),
    );
const card = (name: string) =>
  list().getByRole('article', { name: `${name}さんの申請` });
const status = (label: string) =>
  screen.getByRole('radio', { name: new RegExp(`^${label}`) });
/** 絞り込みに出る件数 */
const count = (label: string) =>
  Number(status(label).closest('label')?.textContent?.match(/\d+/)?.[0]);
const seat = () => screen.getByRole('meter', { name: 'プレイヤーの席' });
const approveButton = (name: string) =>
  screen.getByRole('button', { name: `${name}の申請を承認する` });
const rejectButton = (name: string) =>
  screen.getByRole('button', { name: `${name}の申請を拒否する` });
const openReject = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) => {
  await user.click(rejectButton(name));
  const dialog = await screen.findByRole('alertdialog', {
    name: `${name}さんの申請を拒否しますか？`,
  });
  return {
    dialog,
    press: (button: string) =>
      user.click(within(dialog).getByRole('button', { name: button })),
  };
};

beforeEach(() => {
  mockVisibleClientRects();
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(function ResizeObserver() {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    }),
  );
  vi.mocked(isSessionManager).mockImplementation(async (_, userId) =>
    [CREATOR_ID, gm.userId].includes(userId),
  );
  return () => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  };
});

describe('参加申請の管理画面を開ける人', () => {
  it(
    '未ログインなら、申請を取得せずにログインの案内を出す',
    {
      meta: {
        criteria: ['sessions.participation.access.applications-page-login'],
      },
    },
    async () => {
      await open({ viewerId: null });

      expect(
        screen.getByText('参加申請を管理するにはログインが必要です'),
      ).toBeVisible();
      expect(
        screen.getByRole('button', { name: 'ログイン / 新規登録' }),
      ).toBeEnabled();
      expect(getApplications).not.toHaveBeenCalled();
      expect(screen.queryByRole('article')).toBeNull();
    },
  );

  it(
    '作成者でも GM でもない人は、申請を取得せずにセッションの詳細へ移る',
    {
      meta: {
        criteria: [
          'sessions.participation.access.applications-page-manager-only',
        ],
      },
    },
    async () => {
      for (const viewerId of [
        player.userId,
        applicant.userId,
        'id-無関係の人',
      ]) {
        await expect(open({ viewerId })).rejects.toMatchObject({
          digest: expect.stringMatching(
            new RegExp(`^NEXT_REDIRECT;[a-z]+;/sessions/${id};`),
          ),
        });
      }
      expect(getApplications).not.toHaveBeenCalled();

      for (const viewerId of [CREATOR_ID, gm.userId]) {
        await open({ viewerId });
        expect(names()).not.toHaveLength(0);
      }
    },
  );

  it(
    '主催者かを確認できなければ、詳細へ移さず、確認できなかったことと再試行を出す',
    {
      meta: {
        criteria: ['sessions.participation.error.manager-check'],
        commonEvidence: ['applications-permission-check-retry'],
      },
    },
    async () => {
      const user = userEvent.setup();
      vi.mocked(isSessionManager).mockRejectedValueOnce(
        new Error('connection refused: db.internal'),
      );
      const page = await open();
      refresh.mockImplementation(() => page.refresh(allApplications));

      expect(screen.getByRole('alert')).toHaveTextContent(
        /^権限を確認できませんでした再試行$/,
      );
      expect(getApplications).not.toHaveBeenCalled();
      expect(screen.queryByText(/申請はありません/)).toBeNull();

      await user.click(screen.getByRole('button', { name: '再試行' }));
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
    },
  );

  it(
    '申請の一覧を取得できなければ、読み込めなかったことと再試行を出す',
    { meta: { criteria: ['sessions.participation.error.applications-load'] } },
    async () => {
      vi.mocked(getPageViewerId).mockResolvedValue(CREATOR_ID);
      vi.mocked(getApplications).mockResolvedValue(err(new Error('接続切れ')));
      vi.mocked(getApplicationSessionSummary).mockResolvedValue(ok(summary));
      await renderRoute(
        () => ApplicationsPage({ params: Promise.resolve({ id }) }),
        SessionsErrorPage,
      );

      expect(screen.getByRole('alert')).toHaveTextContent(
        'セッションを取得できませんでした',
      );
      expect(screen.getByRole('button', { name: '再試行' })).toBeEnabled();
    },
  );
});

describe('参加申請の一覧', () => {
  it(
    '承認待ちだけを新しい順に並べ、件数を出す',
    { meta: { criteria: ['sessions.participation.review.default-view'] } },
    async () => {
      await open();

      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
      expect(status('承認待ち')).toBeChecked();
      expect(heading().parentElement).toHaveTextContent('3件');
    },
  );

  it(
    'カードに申請者へのリンク・申請日時・枠・一言メッセージを出す',
    {
      meta: {
        criteria: [
          'users.url.site-links#applicant',
          'sessions.participation.review.card',
        ],
      },
    },
    async () => {
      await open();

      const withMessage = within(card('かすみ'));
      expect(withMessage.getByRole('link', { name: 'かすみ' })).toHaveAttribute(
        'href',
        `/users/@${kasumi.user.userName}`,
      );
      expect(withMessage.getByText('3月1日 19:00')).toBeVisible();
      expect(withMessage.getByText('PL')).toBeVisible();
      expect(withMessage.getByRole('blockquote')).toHaveTextContent(
        '初めてですが参加したいです',
      );

      const withoutMessage = within(card('あおい'));
      expect(withoutMessage.getByText('3月2日 22:03')).toBeVisible();
      expect(withoutMessage.getByText('観戦')).toBeVisible();
      expect(withoutMessage.queryByRole('blockquote')).toBeNull();
    },
  );

  it('申請日時は、DB の日時を日本時間で出す', async () => {
    await open({
      applications: [{ ...kasumi, appliedAt: '2026-03-01T16:11:00+00:00' }],
    });

    expect(within(card('かすみ')).getByText('3月2日 01:11')).toBeVisible();
  });

  it(
    '状態で絞り込み、選んだ状態を URL に反映する',
    { meta: { criteria: ['sessions.participation.review.filter-status'] } },
    async () => {
      const user = userEvent.setup();
      const choices = [
        {
          label: 'すべて',
          from: '',
          url: 'all',
          shown: ['たくみ', 'さくら', 'あおい', 'かすみ', 'なぎさ'],
        },
        {
          label: '承認済み',
          from: '',
          url: 'confirmed',
          shown: ['たくみ', 'なぎさ'],
        },
        // 既定の状態を選ぶと、URL から条件が消える
        {
          label: '承認待ち',
          from: '?status=confirmed',
          url: null,
          shown: ['さくら', 'あおい', 'かすみ'],
        },
      ];
      for (const { label, from, url, shown } of choices) {
        const { onUrlUpdate } = await open({ searchParams: from });
        await user.click(status(label));

        expect(names()).toEqual(shown);
        await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
        expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('status')).toBe(
          url,
        );
      }
    },
  );

  it(
    'ユーザー名か表示名の一部で検索できる',
    { meta: { criteria: ['sessions.participation.review.search-name'] } },
    async () => {
      const user = userEvent.setup();
      await open();
      const search = screen.getByRole('searchbox', { name: '申請者名で検索' });

      await user.type(search, 'くら');
      expect(names()).toEqual(['さくら']);
      await user.clear(search);
      await user.type(search, 'int');
      expect(names()).toEqual(['あおい']);
    },
  );

  it(
    '新しい順・古い順・名前順に並べ替える',
    {
      meta: {
        criteria: [
          'sessions.participation.review.sort-newest',
          'sessions.participation.review.sort-oldest',
          'sessions.participation.review.sort-name',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      await open();
      const sort = within(screen.getByRole('radiogroup', { name: '並び替え' }));
      const choose = (name: string) =>
        user.click(sort.getByRole('radio', { name }));

      await choose('古い順');
      expect(names()).toEqual(['かすみ', 'あおい', 'さくら']);
      await choose('新しい順');
      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
      await choose('名前順');
      expect(names()).toEqual(['あおい', 'かすみ', 'さくら']);
    },
  );

  it(
    'プレイヤーの席の使用数と上限、承認済みの観戦者の人数を出す',
    { meta: { criteria: ['sessions.participation.review.seat-meter'] } },
    async () => {
      await open({ overrides: { remainingSeatCount: 3 } });

      expect(screen.getByText('1 / 4')).toBeVisible();
      expect(seat()).toHaveAttribute('aria-valuetext', '4席中1席使用');
      // 承認待ちの観戦者（あおい）は数えない
      expect(screen.getByText(/^観戦者 1人/)).toBeVisible();
    },
  );

  it(
    '申請が無いときは選んだ状態ごとに、検索に一致しないときは検索用の案内を出す',
    { meta: { criteria: ['sessions.participation.review.empty-by-status'] } },
    async () => {
      const user = userEvent.setup();
      await open({ applications: [confirmed] });
      expect(list().getByText('承認待ちの申請はありません')).toBeVisible();
      await open({ applications: [kasumi], searchParams: '?status=confirmed' });
      expect(list().getByText('承認済みの申請はありません')).toBeVisible();
      await open({ applications: [], searchParams: '?status=all' });
      expect(list().getByText('申請はありません')).toBeVisible();

      await open();
      await user.type(
        screen.getByRole('searchbox', { name: '申請者名で検索' }),
        'いない人',
      );
      expect(
        list().getByText('検索条件に一致する申請はありません'),
      ).toBeVisible();
      expect(names()).toEqual([]);
    },
  );
});

describe('申請の承認と拒否', () => {
  it(
    '承認すると、応答を待たずに承認済みになり、件数と席が変わる',
    {
      meta: {
        criteria: [
          'sessions.participation.review.approve',
          'sessions.participation.review.done-notice',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const page = await open({ searchParams: '?status=all' });
      const { respond } = holdResponse(approveApplicationAction);
      await user.click(approveButton('かすみ'));

      expect(approveApplicationAction).toHaveBeenCalledExactlyOnceWith(
        id,
        kasumi.userId,
        kasumi.participantType,
        false,
      );
      expect(within(card('かすみ')).getByText('承認済み')).toBeVisible();
      expect(count('承認待ち')).toBe(2);
      expect(count('承認済み')).toBe(3);
      expect(seat()).toHaveAttribute('aria-valuenow', '3');
      expect(screen.queryByText('かすみさんの申請を承認しました')).toBeNull();

      await page.refresh(
        allApplications.map((application) =>
          application === kasumi
            ? { ...kasumi, participantStatus: 'CONFIRMED' }
            : application,
        ),
        1,
      );
      await respond(ok(undefined));

      expect(screen.getByRole('status')).toHaveTextContent(
        'かすみさんの申請を承認しました',
      );
      expect(heading()).toHaveFocus();
      expect(within(card('かすみ')).getByText('承認済み')).toBeVisible();
      expect(seat()).toHaveAttribute('aria-valuenow', '3');
    },
  );

  it(
    '拒否は確認を挟み、キャンセルすると申請を残す',
    { meta: { criteria: ['sessions.participation.review.reject-confirm'] } },
    async () => {
      const user = userEvent.setup();
      await open();
      const { dialog, press } = await openReject(user, 'かすみ');
      await press('キャンセル');

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(rejectApplicationAction).not.toHaveBeenCalled();
      expect(names()).toContain('かすみ');
      expect(count('承認待ち')).toBe(3);
    },
  );

  it(
    '拒否すると、応答を待たずに一覧と件数から消える',
    {
      meta: {
        criteria: [
          'sessions.participation.review.reject',
          'sessions.participation.review.done-notice',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const page = await open();
      const { respond } = holdResponse(rejectApplicationAction);
      const { press } = await openReject(user, 'かすみ');
      await press('拒否する');

      expect(rejectApplicationAction).toHaveBeenCalledExactlyOnceWith(
        id,
        kasumi.userId,
        false,
      );
      await waitFor(() => expect(names()).toEqual(['さくら', 'あおい']));
      expect(count('承認待ち')).toBe(2);
      expect(count('すべて')).toBe(4);

      await page.refresh(
        allApplications.filter((application) => application !== kasumi),
      );
      await respond(ok(undefined));

      expect(screen.getByRole('status')).toHaveTextContent(
        'かすみさんの申請を拒否しました',
      );
      await waitFor(() => expect(heading()).toHaveFocus());
      expect(names()).toEqual(['さくら', 'あおい']);
    },
  );

  it(
    '承認に失敗すると、承認待ち・件数・席が元に戻り、カードにエラーを出してフォーカスを移す',
    {
      meta: {
        criteria: [
          'sessions.participation.error.review',
          'sessions.participation.a11y.review-error-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      await open();
      const { respond } = holdResponse(approveApplicationAction);
      await user.click(approveButton('かすみ'));
      expect(names()).toEqual(['さくら', 'あおい']);
      await respond(err({ message: FAILED }));

      expect(
        await within(card('かすみ')).findByRole('alert'),
      ).toHaveTextContent(FAILED);
      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
      await waitFor(() => expect(approveButton('かすみ')).toBeEnabled());
      expect(count('承認待ち')).toBe(3);
      expect(seat()).toHaveAttribute('aria-valuenow', '2');
      expect(card('かすみ')).toHaveFocus();
      expect(card('かすみ')).toHaveAccessibleDescription(FAILED);
    },
  );

  it(
    '拒否に失敗すると、承認待ちと件数が元に戻り、カードにエラーを出してフォーカスを移す',
    {
      meta: {
        criteria: [
          'sessions.participation.error.reject',
          'sessions.participation.a11y.review-error-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      await open();
      const { respond } = holdResponse(rejectApplicationAction);
      const { press } = await openReject(user, 'かすみ');
      await press('拒否する');
      await waitFor(() => expect(names()).toEqual(['さくら', 'あおい']));
      await respond(err({ message: FAILED }));

      expect(
        await within(card('かすみ')).findByRole('alert'),
      ).toHaveTextContent(FAILED);
      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
      await waitFor(() => expect(rejectButton('かすみ')).toBeEnabled());
      expect(count('承認待ち')).toBe(3);
      await waitFor(() => expect(card('かすみ')).toHaveFocus());
    },
  );

  it(
    '応答が途切れても、送り直しで成功の応答が届けば、承認・拒否ができたことを伝える',
    { meta: { criteria: ['sessions.participation.error.answer-lost'] } },
    async () => {
      const lost = new TypeError('Failed to fetch');
      const sent = (action: { mock: { calls: unknown[][] } }) =>
        action.mock.calls.map((args) => args.at(-1));
      const user = userEvent.setup();

      await open();
      const approve = vi.mocked(approveApplicationAction);
      approve.mockRejectedValueOnce(lost).mockResolvedValueOnce(ok(undefined));
      await user.click(approveButton('かすみ'));
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          'かすみさんの申請を承認しました',
        ),
      );
      expect(sent(approve)).toEqual([false, true]);
      cleanup();

      await open();
      const reject = vi.mocked(rejectApplicationAction);
      reject.mockRejectedValueOnce(lost).mockResolvedValueOnce(ok(undefined));
      const single = await openReject(user, 'かすみ');
      await single.press('拒否する');
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          'かすみさんの申請を拒否しました',
        ),
      );
      expect(sent(reject)).toEqual([false, true]);
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it(
    '承認の応答を受け取れないと、承認待ちに戻し、結果が分からないことを伝える',
    {
      meta: {
        criteria: ['sessions.participation.error.no-answer'],
        commonEvidence: ['applications-approve-unknown'],
      },
    },
    async () => {
      const user = userEvent.setup();
      await open();
      vi.mocked(approveApplicationAction).mockRejectedValue(
        new TypeError('Failed to fetch'),
      );
      await user.click(approveButton('かすみ'));

      await waitFor(() =>
        expect(within(card('かすみ')).getByRole('alert')).toHaveTextContent(
          'サーバーに接続できず、参加申請を承認できたか確認できませんでした',
        ),
      );
      await waitFor(() => expect(approveButton('かすみ')).toBeEnabled());
    },
  );

  it(
    '拒否の応答を受け取れないと、一覧に戻し、結果が分からないことを伝える',
    {
      meta: {
        criteria: ['sessions.participation.error.no-answer'],
        commonEvidence: ['applications-reject-unknown'],
      },
    },
    async () => {
      const user = userEvent.setup();
      await open();
      vi.mocked(rejectApplicationAction).mockRejectedValue(
        new TypeError('Failed to fetch'),
      );
      const { press } = await openReject(user, 'かすみ');
      await press('拒否する');

      await waitFor(() =>
        expect(within(card('かすみ')).getByRole('alert')).toHaveTextContent(
          'サーバーに接続できず、参加申請を拒否できたか確認できませんでした',
        ),
      );
      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
      await waitFor(() => expect(rejectButton('かすみ')).toBeEnabled());
    },
  );

  it(
    '席が埋まるとプレイヤーだけ承認できず、理由を添えて伝える',
    {
      meta: {
        criteria: [
          'sessions.participation.review.seat-full',
          'sessions.participation.a11y.seat-full-reason',
          'sessions.participation.a11y.review-button-names',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      vi.mocked(approveApplicationAction).mockResolvedValue(ok(undefined));
      await open({ overrides: { remainingSeatCount: 0 } });

      const blocked = approveButton('かすみ');
      expect(
        within(card('かすみ')).getByText('プレイヤーの席が埋まっています'),
      ).toBeVisible();
      expect(blocked).toHaveAttribute('aria-disabled', 'true');
      expect(blocked).toHaveAccessibleDescription(
        'プレイヤーの席が埋まっています',
      );
      blocked.focus();
      expect(blocked).toHaveFocus();
      await user.keyboard('{Enter}');
      await user.click(blocked);
      expect(approveApplicationAction).not.toHaveBeenCalled();

      await waitFor(() => expect(rejectButton('かすみ')).toBeEnabled());
      expect(
        within(card('あおい')).queryByText('プレイヤーの席が埋まっています'),
      ).toBeNull();
      await user.click(approveButton('あおい'));
      expect(approveApplicationAction).toHaveBeenCalledExactlyOnceWith(
        id,
        aoi.userId,
        aoi.participantType,
        false,
      );
    },
  );

  it(
    '承認と拒否は、完了と中止では出さず、進行中までは出す',
    {
      meta: {
        criteria: [
          'sessions.participation.review.in-progress-shown',
          'sessions.participation.review.ended-hidden',
        ],
      },
    },
    async () => {
      for (const sessionPhase of [
        'RECRUITING',
        'PREPARATION',
        'IN_PROGRESS',
      ] as const) {
        await open({ overrides: { sessionPhase } });
        for (const name of names()) {
          expect(approveButton(name ?? '')).toBeEnabled();
          expect(rejectButton(name ?? '')).toBeEnabled();
        }
      }
      for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
        await open({ overrides: { sessionPhase } });
        expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
        expect(screen.queryByRole('button', { name: /承認|拒否/ })).toBeNull();
      }
    },
  );
});

describe('GM の交代の確認', () => {
  const openReplace = async (user: ReturnType<typeof userEvent.setup>) => {
    await open({
      applications: [newKeeper],
      overrides: { keeper: currentKeeper },
    });
    await user.click(approveButton('つばさ'));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'GMが入れ替わります',
    });
    return {
      dialog,
      button: (name: string) => within(dialog).getByRole('button', { name }),
    };
  };

  it(
    'GM が決まっているときの承認は、2人の名前を並べた確認を挟み、キャンセルすると何も変えない',
    {
      meta: {
        criteria: [
          'sessions.participation.review.keeper-replace-warning',
          'sessions.participation.review.keeper-replace-cancel',
          'sessions.participation.a11y.keeper-replace-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const { dialog, button } = await openReplace(user);

      expect(dialog).toBeVisible();
      expect(dialog).toHaveAccessibleDescription(
        '今のGMのはるかさんは参加から外れ、つばささんが新しいGMになります。',
      );
      await waitFor(() => expect(button('キャンセル')).toHaveFocus());
      await user.click(button('キャンセル'));

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(approveApplicationAction).not.toHaveBeenCalled();
      expect(names()).toEqual(['つばさ']);
      await waitFor(() => expect(approveButton('つばさ')).toBeEnabled());
    },
  );

  it('GM の枠の承認の応答を待つ間に別の人を承認すると、その人と入れ替わることを確かめる', async () => {
    const user = userEvent.setup();
    const other = {
      ...newKeeper,
      userId: kasumi.userId,
      user: { ...newKeeper.user, userName: 'kasumi', nickname: 'かすみ' },
    };
    const { respond } = holdResponse(approveApplicationAction);
    await open({
      applications: [newKeeper, other],
      overrides: { keeper: null },
    });
    await user.click(approveButton('つばさ'));
    await waitFor(() => expect(names()).toEqual(['かすみ']));
    await user.click(approveButton('かすみ'));

    expect(
      await screen.findByRole('alertdialog', { name: 'GMが入れ替わります' }),
    ).toHaveAccessibleDescription(
      '今のGMのつばささんは参加から外れ、かすみさんが新しいGMになります。',
    );
    expect(approveApplicationAction).toHaveBeenCalledOnce();
    await respond(ok(undefined));
  });

  it('GM が決まっていないとき、本人がすでに GM のとき、GM の枠でないときは、確認を挟まない', async () => {
    const user = userEvent.setup();
    vi.mocked(approveApplicationAction).mockResolvedValue(ok(undefined));
    for (const [application, keeper] of [
      [newKeeper, null],
      [newKeeper, { ...currentKeeper, userId: newKeeper.userId }],
      [kasumi, currentKeeper],
    ] as const) {
      vi.mocked(approveApplicationAction).mockClear();
      await open({ applications: [application], overrides: { keeper } });
      await user.click(approveButton(application.user.nickname));
      expect(approveApplicationAction).toHaveBeenCalledExactlyOnceWith(
        id,
        application.userId,
        application.participantType,
        false,
      );
      expect(screen.queryByRole('alertdialog')).toBeNull();
    }
  });

  it(
    '確認で承認すると、応答を待つ間は重ねて送れず、失敗すると承認待ちに戻してエラーを伝える',
    { meta: { commonEvidence: ['applications-keeper-replace-failure'] } },
    async () => {
      const user = userEvent.setup();
      const { respond } = holdResponse(approveApplicationAction);
      const { dialog, button } = await openReplace(user);
      await user.dblClick(button('承認する'));

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(names()).toEqual([]);
      expect(count('承認待ち')).toBe(0);
      expect(count('承認済み')).toBe(1);
      expect(
        screen.queryByRole('button', { name: 'つばさの申請を承認する' }),
      ).toBeNull();
      expect(approveApplicationAction).toHaveBeenCalledExactlyOnceWith(
        id,
        newKeeper.userId,
        'KEEPER',
        false,
      );
      await respond(err({ message: FAILED }));

      expect(
        await within(card('つばさ')).findByRole('alert'),
      ).toHaveTextContent(FAILED);
      await waitFor(() => expect(approveButton('つばさ')).toBeEnabled());
      expect(count('承認待ち')).toBe(1);
      expect(count('承認済み')).toBe(0);
    },
  );

  it(
    '確認で承認した応答を受け取れないと、生のエラーを出さず、結果が分からないことを伝える',
    { meta: { commonEvidence: ['applications-keeper-replace-unknown'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(approveApplicationAction).mockRejectedValue(
        new TypeError('Failed to fetch'),
      );
      const { button } = await openReplace(user);
      await user.click(button('承認する'));

      await waitFor(() =>
        expect(within(card('つばさ')).getByRole('alert')).toHaveTextContent(
          'サーバーに接続できず、参加申請を承認できたか確認できませんでした',
        ),
      );
      expect(document.body).not.toHaveTextContent('Failed to fetch');
      await waitFor(() => expect(approveButton('つばさ')).toBeEnabled());
    },
  );
});

describe('承認待ちの申請の一括拒否', () => {
  const PREPARATION = { sessionPhase: 'PREPARATION' } as const;
  const bulkButton = () =>
    screen.queryByRole('button', { name: '承認待ちをすべて拒否する' });
  const openBulk = async (user: ReturnType<typeof userEvent.setup>) => {
    const trigger = bulkButton();
    if (!trigger) throw new Error('一括拒否のボタンがありません');
    await user.click(trigger);
    const dialog = await screen.findByRole('alertdialog', {
      name: '承認待ち 3 件をすべて拒否しますか？',
    });
    const button = (name: string) =>
      within(dialog).getByRole('button', { name });
    return {
      dialog,
      button,
      reason: within(dialog).getByRole('textbox', { name: '拒否の理由' }),
      press: (name: string) => user.click(button(name)),
    };
  };

  it(
    '絞り込みと検索をしていても承認待ちの全件が消え、件数を知らせて見出しへフォーカスを移す',
    {
      meta: {
        criteria: [
          'sessions.participation.review.bulk-reject',
          'sessions.participation.review.bulk-reject-done',
        ],
        commonEvidence: ['applications-bulk-reject-pending'],
      },
    },
    async () => {
      const user = userEvent.setup();
      const page = await open({
        overrides: PREPARATION,
        searchParams: '?status=all&q=かすみ',
      });
      expect(names()).toEqual(['かすみ']);
      const { respond } = holdResponse(rejectAllApplicationsAction);
      const { dialog, reason, press } = await openBulk(user);
      await user.type(reason, '日程が合わないため');
      await press('すべて拒否する');

      expect(rejectAllApplicationsAction).toHaveBeenCalledExactlyOnceWith(
        id,
        {
          reason: '日程が合わないため',
        },
        false,
      );
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(names()).toEqual([]);
      expect(count('承認待ち')).toBe(0);
      expect(count('承認済み')).toBe(2);
      expect(count('すべて')).toBe(2);
      expect(bulkButton()).toBeNull();
      expect(screen.getByRole('status')).toBeEmptyDOMElement();

      await page.refresh([watcher, confirmed]);
      await respond(ok(3));

      expect(screen.getByRole('status')).toHaveTextContent(
        '3 件の申請を拒否しました',
      );
      await waitFor(() => expect(heading()).toHaveFocus());
      expect(count('承認待ち')).toBe(0);
    },
  );

  it(
    'ログインが切れていたら案内を開いて申請を戻し、ログインし直すと理由が戻って拒否できる',
    {
      meta: {
        criteria: [
          'common.login-expired.prompt#bulk-reject',
          'common.login-expired.restore#bulk-reject',
          'common.login-expired.focus#bulk-reject',
          'common.login-expired.discard#bulk-reject',
        ],
      },
    },
    async () => {
      blurDisabledElements();
      window.localStorage.clear();
      const expired = err({
        reason: 'unauthenticated',
        message: 'ログインが必要です',
      } as const);
      vi.mocked(rejectAllApplicationsAction)
        .mockResolvedValueOnce(expired)
        .mockResolvedValueOnce(expired)
        .mockResolvedValueOnce(ok(3));
      const user = userEvent.setup();
      const Wrapper = ({ children }: PropsWithChildren) => (
        <JotaiProvider>
          <AuthPromptProvider>
            {children}
            <SystemMessage />
          </AuthPromptProvider>
        </JotaiProvider>
      );
      const options = { overrides: PREPARATION, Wrapper };
      await open(options);
      const { reason, press } = await openBulk(user);
      await user.type(reason, '満席のため');
      await press('すべて拒否する');

      expect(
        await screen.findByText(
          'ログインが切れたため、承認待ちの申請を拒否できませんでした。入力した内容は残っています。ログインしてから、もう一度お試しください。',
        ),
      ).toBeVisible();
      expect(screen.queryByText(/ログインが必要です/)).toBeNull();
      await closeLoginPrompt(user);
      await waitFor(() => expect(bulkButton()).toHaveFocus());
      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
      expect(screen.queryByRole('alert')).toBeNull();
      expect((await openBulk(user)).reason).toHaveValue('満席のため');

      await open(options);
      const dialog = within(await screen.findByRole('alertdialog'));
      expect(dialog.getByRole('textbox')).toHaveValue('満席のため');
      expect(
        screen.getByText('ログインの前に入力していた内容を戻しました'),
      ).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'すべて拒否する' }));
      await waitFor(() =>
        expect(rejectAllApplicationsAction).toHaveBeenCalledTimes(2),
      );
      expect(rejectAllApplicationsAction).toHaveBeenLastCalledWith(
        id,
        {
          reason: '満席のため',
        },
        false,
      );

      // もう一度切れても、同じ画面のままログインし直して拒否できれば、残した入力は消える
      await closeLoginPrompt(user);
      expect(window.localStorage.length).toBeGreaterThan(0);
      await waitFor(() => expect(bulkButton()).toHaveFocus());
      const retry = await openBulk(user);
      expect(retry.reason).toHaveValue('満席のため');
      await retry.press('すべて拒否する');
      await waitFor(() => expect(window.localStorage).toHaveLength(0));
      expect(rejectAllApplicationsAction).toHaveBeenCalledTimes(3);
      await open(options);
      expect(
        screen.queryByText('ログインの前に入力していた内容を戻しました'),
      ).toBeNull();
    },
  );

  it(
    '確認は件数と理由の欄を示して「キャンセル」から始まり、キャンセルすると申請を残す',
    {
      meta: {
        criteria: [
          'sessions.participation.review.bulk-reject-confirm',
          'sessions.participation.a11y.bulk-reject-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      await open({ overrides: PREPARATION });
      const { dialog, button, reason, press } = await openBulk(user);
      expect(reason).toBeVisible();
      await waitFor(() => expect(button('キャンセル')).toHaveFocus());
      await press('キャンセル');

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(rejectAllApplicationsAction).not.toHaveBeenCalled();
      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
      expect(count('承認待ち')).toBe(3);
    },
  );

  it(
    '失敗すると、全件と件数が元に戻り、エラーを出して見出しへフォーカスを移す',
    {
      meta: {
        criteria: [
          'sessions.participation.error.bulk-reject',
          'sessions.participation.a11y.bulk-reject-error-focus',
        ],
        commonEvidence: ['applications-bulk-reject-failure'],
      },
    },
    async () => {
      const user = userEvent.setup();
      await open({ overrides: PREPARATION });
      const { respond } = holdResponse(rejectAllApplicationsAction);
      const { reason, press } = await openBulk(user);
      await user.type(reason, '満席のため');
      await press('すべて拒否する');
      await waitFor(() => expect(names()).toEqual([]));
      await respond(err({ message: FAILED }));

      expect(await screen.findByRole('alert')).toHaveTextContent(FAILED);
      await waitFor(() =>
        expect(names()).toEqual(['さくら', 'あおい', 'かすみ']),
      );
      expect(count('承認待ち')).toBe(3);
      await waitFor(() => expect(heading()).toHaveFocus());

      // 書いた理由を残し、送り直すと前のエラーを消す
      const retry = holdResponse(rejectAllApplicationsAction);
      const again = await openBulk(user);
      expect(again.reason).toHaveValue('満席のため');
      await again.press('すべて拒否する');
      await waitFor(() => expect(names()).toEqual([]));
      expect(screen.queryByRole('alert')).toBeNull();
      await retry.respond(ok(3));
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          '3 件の申請を拒否しました',
        ),
      );
    },
  );

  it(
    '応答が途切れても、送り直しで成功の応答が届けば、拒否した件数を伝える',
    { meta: { criteria: ['sessions.participation.error.answer-lost'] } },
    async () => {
      const user = userEvent.setup();
      await open({ overrides: PREPARATION });
      const rejectAll = vi.mocked(rejectAllApplicationsAction);
      rejectAll
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(ok(3));
      const { press } = await openBulk(user);
      await press('すべて拒否する');
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          '3 件の申請を拒否しました',
        ),
      );
      const calls: unknown[][] = rejectAll.mock.calls;
      expect(calls.map((args) => args.at(-1))).toEqual([false, true]);
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it(
    '応答を受け取れないと、一覧に戻し、結果が分からないことを伝える',
    {
      meta: {
        criteria: ['sessions.participation.error.no-answer'],
        commonEvidence: ['applications-bulk-reject-unknown'],
      },
    },
    async () => {
      const user = userEvent.setup();
      await open({ overrides: PREPARATION });
      vi.mocked(rejectAllApplicationsAction).mockRejectedValue(
        new TypeError('Failed to fetch'),
      );
      const { press } = await openBulk(user);
      await press('すべて拒否する');

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'サーバーに接続できず、承認待ちの申請を拒否できたか確認できませんでした',
      );
      expect(document.body).not.toHaveTextContent('Failed to fetch');
      await waitFor(() =>
        expect(names()).toEqual(['さくら', 'あおい', 'かすみ']),
      );
    },
  );

  it('1件の承認の応答を待つ間は始められず、承認に失敗して戻った申請も件数に入れて確かめる', async () => {
    const user = userEvent.setup();
    await open({ overrides: PREPARATION });
    const { respond } = holdResponse(approveApplicationAction);
    await user.click(approveButton('かすみ'));
    await waitFor(() => expect(count('承認待ち')).toBe(2));
    expect(bulkButton()).toHaveAttribute('aria-disabled', 'true');
    await user.click(
      screen.getByRole('button', { name: '承認待ちをすべて拒否する' }),
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await respond(err({ message: FAILED }));
    await waitFor(() =>
      expect(bulkButton()).not.toHaveAttribute('aria-disabled'),
    );
    await openBulk(user);
  });

  it(
    '進行中のセッションでも出す',
    {
      meta: {
        criteria: [
          'sessions.participation.review.bulk-reject-in-progress-shown',
        ],
      },
    },
    async () => {
      await open({ overrides: { sessionPhase: 'IN_PROGRESS' } });
      expect(bulkButton()).toBeVisible();
    },
  );

  it(
    '募集中のセッションには出さない',
    {
      meta: {
        criteria: [
          'sessions.participation.review.bulk-reject-recruiting-hidden',
        ],
      },
    },
    async () => {
      await open({ overrides: { sessionPhase: 'RECRUITING' } });
      expect(names()).toEqual(['さくら', 'あおい', 'かすみ']);
      expect(bulkButton()).toBeNull();
    },
  );

  it('承認待ちが無ければ出さない', async () => {
    await open({ applications: [confirmed], overrides: PREPARATION });
    expect(bulkButton()).toBeNull();
  });
});

it(
  '承認・拒否・一括拒否の失敗は、出た時点で読み上げられるエラーにする',
  {
    meta: { criteria: ['sessions.participation.a11y.review-error-announced'] },
  },
  async () => {
    const failure = err({ message: FAILED });
    const user = userEvent.setup();
    vi.mocked(approveApplicationAction).mockResolvedValue(failure);
    vi.mocked(rejectApplicationAction).mockResolvedValue(failure);
    vi.mocked(rejectAllApplicationsAction).mockResolvedValue(failure);
    const confirm = async (button: string) =>
      user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', {
          name: button,
        }),
      );
    for (const [name, operate] of [
      ['承認', () => user.click(approveButton('かすみ'))],
      [
        '拒否',
        async () => {
          await user.click(rejectButton('かすみ'));
          await confirm('拒否する');
        },
      ],
      [
        '一括拒否',
        async () => {
          await user.click(
            screen.getByRole('button', { name: '承認待ちをすべて拒否する' }),
          );
          await confirm('すべて拒否する');
        },
      ],
    ] as const) {
      await open({ overrides: { sessionPhase: 'PREPARATION' } });
      expect(screen.queryByRole('alert'), name).toBeNull();
      await operate();
      expect(await screen.findByRole('alert'), name).toHaveTextContent(FAILED);
    }
  },
);
