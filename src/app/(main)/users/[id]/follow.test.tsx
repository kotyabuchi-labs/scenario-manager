import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ErrorPage from './error';
import { removeFollowerAction, setFollowAction } from './follow/actions';
import { getFollowPeople, getIsFollowing } from './follow/adapter';
import UserProfilePage from './page';

import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { getCurrentUserId } from '@/lib/currentUser';
import { err, ok } from '@/types/result';

import type { FollowPeople } from './follow/adapter';

vi.mock('@/lib/currentUser');
vi.mock('./follow/actions', () => ({
  setFollowAction: vi.fn(),
  removeFollowerAction: vi.fn(),
}));
vi.mock('./follow/adapter');
vi.mock('./adapter', () => ({
  getHostedRecruitments: async () => ok([]),
  getUserByPageId: async () =>
    ok({
      userId: 'shiori',
      userName: 'shiori_gm',
      nickname: 'しおり',
      bio: null,
      image: null,
      createdAt: '2026-10-31T15:00:00+00:00',
      lastloginAt: null,
    }),
  getUserPlayRecords: async () => ok({ records: [], isLimited: false }),
  getCompletedPlays: async () => ok([]),
  getUserReviews: async () => ok([]),
}));

const auth = vi.hoisted(() => ({ isAuthenticated: false }));
vi.mock('@/context', () => ({ useAuth: () => auth }));

const refresh = vi.fn();
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh }),
}));

// Ark UI の部品を jsdom で操作するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

const SHIORI = 'shiori';
const AMAMIYA = {
  userId: 'amamiya',
  userName: 'amamiya_trpg',
  nickname: '雨宮',
  image: null,
};
const AOI = {
  userId: 'aoi',
  userName: 'aoi_trpg',
  nickname: 'あおい',
  image: null,
};
const YUZU = {
  userId: 'yuzu',
  userName: 'yuzu_trpg',
  nickname: 'ゆず',
  image: null,
};

/** 利用者を確認できなかった失敗と、画面に出る文。 */
const VIEWER_FAILURES = [
  {
    reason: 'unauthenticated',
    message: 'ログインが必要です',
    shown: (summary: string) => new RegExp(`^ログインが切れたため、${summary}`),
  },
  {
    reason: 'unregistered',
    message: '登録の案内',
    shown: (summary: string) => `${summary}。登録の案内`,
  },
  {
    reason: 'unavailable',
    message: '確認の障害',
    shown: (summary: string) => `${summary}。確認の障害`,
  },
] as const;

type OpenOptions = {
  viewerId?: string | undefined;
  isFollowing?: boolean;
  people?: Partial<FollowPeople> | null;
};

/** 見ている人とフォローの状態だけを決めて、しおりのページを開く。 */
const openPage = async ({
  viewerId,
  isFollowing = false,
  people = {},
}: OpenOptions = {}) => {
  auth.isAuthenticated = viewerId !== undefined;
  vi.mocked(getCurrentUserId).mockResolvedValue(
    viewerId === undefined
      ? err({ reason: 'unauthenticated', message: 'ログインが必要です' })
      : ok(viewerId),
  );
  vi.mocked(getIsFollowing).mockResolvedValue(ok(isFollowing));
  vi.mocked(getFollowPeople).mockResolvedValue(
    people === null
      ? err(new Error('DB の失敗'))
      : ok({ following: [], followers: [], ...people }),
  );
  await renderRoute(
    async () => (
      <JotaiProvider>
        <SystemMessage />
        <AuthPromptProvider>
          {
            await UserProfilePage({
              params: Promise.resolve({ id: '%40shiori' }),
            })
          }
        </AuthPromptProvider>
      </JotaiProvider>
    ),
    ErrorPage,
  );
  return userEvent.setup();
};

/** 保存を、resolve を呼ぶまで途中で止める。 */
const holdSave = () => {
  const save =
    Promise.withResolvers<Awaited<ReturnType<typeof setFollowAction>>>();
  vi.mocked(setFollowAction).mockReturnValue(save.promise);
  return save;
};

const followButton = () =>
  screen.getByRole('button', { name: /^しおりさんをフォロー(する|中)$/ });
const openFollowers = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /フォロワー$/ }));
  return screen.findByRole('dialog', { name: /^フォロワー/ });
};
/** ゆずのメニューから、外す確認を開く。 */
const askToRemoveYuzu = async (user: ReturnType<typeof userEvent.setup>) => {
  const list = await openFollowers(user);
  await user.click(
    within(list).getByRole('button', { name: 'ゆずさんの操作' }),
  );
  await user.click(
    await screen.findByRole('menuitem', { name: 'フォロワーから外す' }),
  );
  return screen.findByRole('alertdialog', {
    name: 'ゆずさんをフォロワーから外しますか？',
  });
};

beforeEach(() => {
  vi.resetAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});

describe('フォローのボタン', () => {
  it(
    'ほかの利用者のページには出し、自分のページには出さない',
    { meta: { criteria: ['users.follow.access.button-hidden-self'] } },
    async () => {
      await openPage({ viewerId: SHIORI });

      expect(screen.getByRole('heading', { name: 'しおり' })).toBeVisible();
      expect(screen.queryByRole('button', { name: /フォローする/ })).toBeNull();
    },
  );

  it(
    '未ログインで押すと、保存せずにログインの案内を開く',
    { meta: { criteria: ['users.follow.access.guest-button'] } },
    async () => {
      const user = await openPage();

      expect(followButton()).toHaveTextContent('フォローする');
      await user.click(followButton());

      expect(
        await screen.findByText('フォローするにはログインが必要です。'),
      ).toBeVisible();
      expect(setFollowAction).not.toHaveBeenCalled();
    },
  );

  const expectOptimisticToggle = async (before: string, after: string) => {
    const save = holdSave();
    const user = await openPage({
      viewerId: 'viewer',
      isFollowing: before === 'フォロー中',
    });
    expect(followButton()).toHaveTextContent(before);

    await user.click(followButton());

    await waitFor(() => expect(followButton()).toHaveTextContent(after));
    expect(setFollowAction).toHaveBeenCalledExactlyOnceWith(
      SHIORI,
      after === 'フォロー中',
    );
    // 保存の途中のまま終えると、次のテストの更新まで待たせる
    await act(async () => save.resolve(ok(undefined)));
  };

  it(
    '「フォローする」を押すと、応答を待たずに「フォロー中」に変わる',
    { meta: { criteria: ['users.follow.toggle.on'] } },
    async () => {
      await expectOptimisticToggle('フォローする', 'フォロー中');
    },
  );

  it(
    '「フォロー中」を押すと、応答を待たずに「フォローする」に戻る',
    { meta: { criteria: ['users.follow.toggle.off'] } },
    async () => {
      await expectOptimisticToggle('フォロー中', 'フォローする');
    },
  );

  it(
    '保存に失敗すると、フォローする・やめるのどちらでも、押す前の表示に戻し、失敗したことを知らせる',
    {
      meta: {
        criteria: ['users.follow.error.toggle-failed'],
        commonEvidence: ['follow-toggle-failure'],
      },
    },
    async () => {
      for (const [before, during] of [
        ['フォローする', 'フォロー中'],
        ['フォロー中', 'フォローする'],
      ] as const) {
        const save = holdSave();
        const user = await openPage({
          viewerId: 'viewer',
          isFollowing: before === 'フォロー中',
        });
        await user.click(followButton());
        await waitFor(() => expect(followButton()).toHaveTextContent(during));
        // 応答を待つ間に押しても、重ねて送らない
        await user.click(followButton());
        expect(setFollowAction).toHaveBeenCalledOnce();
        vi.mocked(setFollowAction).mockClear();

        save.resolve(err({ message: 'フォローを変更できませんでした' }));

        expect(
          await screen.findByText('フォローを変更できませんでした'),
        ).toBeInTheDocument();
        await waitFor(() => expect(followButton()).toHaveTextContent(before));
        cleanup();
      }
    },
  );

  it(
    '利用者を確認できないと、ログインが切れたときはログインの案内を、ほかはその理由を出す',
    { meta: { commonEvidence: ['follow-toggle-viewer'] } },
    async () => {
      for (const { reason, message, shown } of VIEWER_FAILURES) {
        vi.mocked(setFollowAction).mockResolvedValue(err({ reason, message }));
        const user = await openPage({ viewerId: 'viewer' });

        await user.click(followButton());

        expect(
          await screen.findByText(shown('フォローを変更できませんでした')),
        ).toBeInTheDocument();
        expect(screen.queryByRole('dialog') === null).toBe(
          reason !== 'unauthenticated',
        );
        cleanup();
      }
    },
  );

  it(
    '送り直しても応答を受け取れないと、押す前の表示に戻し、変更できたか確認できなかったことを出す',
    {
      meta: {
        criteria: ['users.follow.error.toggle-no-answer'],
        commonEvidence: ['follow-toggle-unknown'],
      },
    },
    async () => {
      vi.mocked(setFollowAction).mockRejectedValue(new Error('fetch failed'));
      const user = await openPage({ viewerId: 'viewer' });

      await user.click(followButton());

      expect(
        await screen.findByText(
          'サーバーに接続できず、フォローを変更できたか確認できませんでした',
        ),
      ).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent('fetch failed');
      await waitFor(() =>
        expect(followButton()).toHaveTextContent('フォローする'),
      );
    },
  );

  it(
    '応答が途切れると裏で同じ操作を送り直し、成功が届けば失敗を知らせない',
    { meta: { criteria: ['users.follow.error.answer-lost'] } },
    async () => {
      const retry =
        Promise.withResolvers<Awaited<ReturnType<typeof setFollowAction>>>();
      vi.mocked(setFollowAction)
        .mockRejectedValueOnce(new Error('fetch failed'))
        .mockReturnValueOnce(retry.promise);
      let user = await openPage({ viewerId: 'viewer' });
      await user.click(followButton());
      await waitFor(() => expect(setFollowAction).toHaveBeenCalledTimes(2));
      const [first, second] = vi.mocked(setFollowAction).mock.calls;
      expect(second).toEqual(first);
      expect(followButton()).toHaveAttribute('aria-disabled', 'true');
      await act(async () => retry.resolve(ok(undefined)));
      expect(screen.queryByText(/できませんでした/)).toBeNull();
      cleanup();

      vi.mocked(removeFollowerAction)
        .mockRejectedValueOnce(new Error('fetch failed'))
        .mockResolvedValueOnce(ok(undefined));
      user = await openPage({
        viewerId: SHIORI,
        people: { followers: [YUZU] },
      });
      const confirm = await askToRemoveYuzu(user);
      await user.click(within(confirm).getByRole('button', { name: '外す' }));
      await waitFor(() =>
        expect(removeFollowerAction).toHaveBeenCalledTimes(2),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: /^外す$/ }),
        ).not.toBeInTheDocument(),
      );
      expect(screen.queryByText(/できませんでした/)).toBeNull();
    },
  );

  it(
    '相手の表示名と、フォローしているかどうかが支援技術に伝わる',
    { meta: { criteria: ['users.follow.a11y.toggle-state'] } },
    async () => {
      for (const isFollowing of [true, false]) {
        await openPage({ viewerId: 'viewer', isFollowing });

        expect(followButton()).toHaveAccessibleName(
          isFollowing ? 'しおりさんをフォロー中' : 'しおりさんをフォローする',
        );
        cleanup();
      }
    },
  );
});

describe('フォロー中とフォロワーの一覧', () => {
  it(
    'ほかの利用者のページには、未ログインでもログイン済みでも、人数も一覧も出さない',
    { meta: { criteria: ['users.follow.list.others-hidden'] } },
    async () => {
      for (const viewerId of [undefined, 'viewer']) {
        await openPage({ viewerId, people: { followers: [YUZU] } });

        expect(screen.getByRole('heading', { name: 'しおり' })).toBeVisible();
        expect(screen.queryByText('フォロー中')).toBeNull();
        expect(screen.queryByText('フォロワー')).toBeNull();
        expect(screen.queryByText('ゆず')).toBeNull();
        cleanup();
      }
    },
  );

  it(
    '1人もいなければ、いないことを一覧に出す',
    { meta: { criteria: ['users.follow.list.empty'] } },
    async () => {
      const user = await openPage({ viewerId: SHIORI });

      const followers = await openFollowers(user);
      expect(followers).toHaveTextContent('まだフォロワーはいません');
      await user.click(
        within(followers).getByRole('button', { name: '閉じる' }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

      await user.click(screen.getByRole('button', { name: /フォロー中$/ }));
      expect(
        await screen.findByRole('dialog', { name: 'フォロー中 0人' }),
      ).toHaveTextContent('まだ誰もフォローしていません');
    },
  );

  it(
    '自分のページに人数を出し、押すと渡された順のまま一覧を開く',
    { meta: { criteria: ['users.follow.list.own'] } },
    async () => {
      const user = await openPage({
        viewerId: SHIORI,
        people: { followers: [YUZU, AOI], following: [AOI] },
      });

      await user.click(
        screen.getByRole('button', { name: /^1\s*フォロー中$/ }),
      );
      const following = await screen.findByRole('dialog', {
        name: 'フォロー中 1人',
      });
      expect(within(following).getByRole('link')).toHaveTextContent('あおい');
      await user.click(
        within(following).getByRole('button', { name: '閉じる' }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

      await user.click(
        screen.getByRole('button', { name: /^2\s*フォロワー$/ }),
      );
      const followers = await screen.findByRole('dialog', {
        name: 'フォロワー 2人',
      });
      expect(
        within(followers)
          .getAllByRole('link')
          .map((link) => link.getAttribute('href')),
      ).toEqual(['/users/@yuzu_trpg', '/users/@aoi_trpg']);
    },
  );

  it(
    'フォロー中の一覧には、外す操作を出さない',
    { meta: { criteria: ['users.url.site-links#follow-people'] } },
    async () => {
      const user = await openPage({
        viewerId: SHIORI,
        people: { following: [YUZU] },
      });

      await user.click(screen.getByRole('button', { name: /フォロー中$/ }));

      const list = await screen.findByRole('dialog', {
        name: 'フォロー中 1人',
      });
      expect(within(list).getByRole('link', { name: 'ゆず' })).toHaveAttribute(
        'href',
        '/users/@yuzu_trpg',
      );
      expect(
        within(list).queryByRole('button', { name: 'ゆずさんの操作' }),
      ).toBeNull();
    },
  );

  it(
    'フォロワーを外せないと、一覧に残し、失敗したことを知らせる',
    {
      meta: {
        criteria: ['users.follow.error.remove-failed'],
        commonEvidence: ['follow-remove-failure'],
      },
    },
    async () => {
      vi.mocked(removeFollowerAction).mockResolvedValue(
        err({ message: 'フォロワーを外せませんでした' }),
      );
      const user = await openPage({
        viewerId: SHIORI,
        people: { followers: [AMAMIYA, YUZU] },
      });
      const confirm = await askToRemoveYuzu(user);

      await user.click(within(confirm).getByRole('button', { name: '外す' }));

      expect(await within(confirm).findByRole('alert')).toHaveTextContent(
        'フォロワーを外せませんでした',
      );
      expect(removeFollowerAction).toHaveBeenCalledExactlyOnceWith('yuzu');
      await user.click(
        within(confirm).getByRole('button', { name: 'キャンセル' }),
      );
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      const list = screen.getByRole('dialog', { name: 'フォロワー 2人' });
      expect(within(list).getByRole('link', { name: 'ゆず' })).toBeVisible();
    },
  );

  it(
    '外す操作の応答を待つ間は、閉じることも送り直すこともできない',
    { meta: { commonEvidence: ['follow-remove-pending'] } },
    async () => {
      const removal =
        Promise.withResolvers<
          Awaited<ReturnType<typeof removeFollowerAction>>
        >();
      vi.mocked(removeFollowerAction).mockReturnValue(removal.promise);
      const user = await openPage({
        viewerId: SHIORI,
        people: { followers: [YUZU] },
      });
      const confirm = await askToRemoveYuzu(user);

      const remove = within(confirm).getByRole('button', { name: '外す' });
      await user.click(remove);
      await user.click(remove);
      await user.keyboard('{Escape}');

      expect(removeFollowerAction).toHaveBeenCalledExactlyOnceWith('yuzu');
      expect(confirm).toBeVisible();
      await act(async () => removal.resolve(ok(undefined)));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(
        within(screen.getByRole('dialog')).getByRole('status'),
      ).toHaveTextContent('ゆずさんをフォロワーから外しました');
    },
  );

  it(
    '外すときに利用者を確認できないと、ログインが切れたときはログインの案内を、ほかはその理由を出す',
    { meta: { commonEvidence: ['follow-remove-viewer'] } },
    async () => {
      for (const { reason, message, shown } of VIEWER_FAILURES) {
        vi.mocked(removeFollowerAction).mockResolvedValue(
          err({ reason, message }),
        );
        const user = await openPage({
          viewerId: SHIORI,
          people: { followers: [YUZU] },
        });
        const confirm = await askToRemoveYuzu(user);

        await user.click(within(confirm).getByRole('button', { name: '外す' }));

        expect(
          await screen.findByText(shown('フォロワーを外せませんでした')),
        ).toBeInTheDocument();
        cleanup();
      }
    },
  );

  it(
    '外す操作を送り直しても応答を受け取れないと、外せたか確認できなかったことを確認に出す',
    {
      meta: {
        criteria: ['users.follow.error.remove-no-answer'],
        commonEvidence: ['follow-remove-unknown'],
      },
    },
    async () => {
      vi.mocked(removeFollowerAction).mockRejectedValue(
        new Error('fetch failed'),
      );
      const user = await openPage({
        viewerId: SHIORI,
        people: { followers: [YUZU] },
      });
      const confirm = await askToRemoveYuzu(user);

      await user.click(within(confirm).getByRole('button', { name: '外す' }));

      expect(await within(confirm).findByRole('alert')).toHaveTextContent(
        'サーバーに接続できず、フォロワーを外せたか確認できませんでした',
      );
      expect(document.body).not.toHaveTextContent('fetch failed');
    },
  );

  it(
    '一覧を読み込めなくてもページは出し、一覧では失敗と再試行を出す',
    { meta: { commonEvidence: ['follow-people-retry'] } },
    async () => {
      const user = await openPage({ viewerId: SHIORI, people: null });

      const list = await openFollowers(user);
      expect(within(list).getByRole('alert')).toHaveTextContent(
        'フォロワーを読み込めませんでした',
      );
      expect(list).not.toHaveTextContent('まだフォロワーはいません');
      expect(document.body).not.toHaveTextContent('DB の失敗');
      await user.click(within(list).getByRole('button', { name: '再試行' }));

      expect(refresh).toHaveBeenCalledOnce();
    },
  );
});
