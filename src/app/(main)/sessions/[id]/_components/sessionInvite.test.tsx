import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { searchUsersAction } from '../../memberSearch/actions';
import { mockSession } from '../__mocks__/detailMocks';
import {
  getInviteCandidatesAction,
  inviteToSessionAction,
} from '../invite/actions';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  applicant,
  CREATOR_ID,
  createDetail,
  gm,
  holdResponse,
  MANAGERS,
  openAsManager,
  openSessionDetail,
  player,
} from '@/__tests__/helpers/sessionDetail';
import { err, ok } from '@/types/result';

import type { UserSummary } from '../../memberSearch/actions';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../actions', () => import('@/__tests__/helpers/sessionDetailActions'));
vi.mock('../invite/actions', () => ({
  getInviteCandidatesAction: vi.fn(),
  inviteToSessionAction: vi.fn(),
}));
vi.mock('../../memberSearch/actions', () => ({ searchUsersAction: vi.fn() }));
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

// ダイアログを何度も開いて入力するため、並列実行の負荷で既定の 5 秒を超えることがある。
vi.setConfig({ testTimeout: 15_000 });

type User = ReturnType<typeof userEvent.setup>;

const LINK_ONLY = {
  sessionPhase: 'RECRUITING',
  visibility: 'LINK_ONLY',
} as const;
const FAILED = '招待を送れませんでした';
const UNAVAILABLE = '。利用者を確認できませんでした';
const UNREGISTERED =
  '。プロフィールが未登録です。登録してから、もう一度お試しください';
const toSummary = (userId: string, nickname: string): UserSummary => ({
  user_id: userId,
  user_name: `user-${nickname}`,
  nickname,
  image: null,
});
const friend = toSummary('01HNEWC0MER000000000000001', '友だちの人');
const regular = toSummary('01HNEWC0MER000000000000002', '常連の人');
const stranger = toSummary('01HNEWC0MER000000000000003', '初対面の人');

const inviteButton = () => screen.queryByRole('button', { name: '招待を送る' });
const openInvite = async (user: User) => {
  await user.click(screen.getByRole('button', { name: '招待を送る' }));
  return screen.findByRole('dialog', { name: '招待を送る' });
};
const searchField = (dialog: HTMLElement) =>
  within(dialog).getByRole('textbox', { name: '利用者を探す' });
const group = (dialog: HTMLElement, name: string) =>
  within(dialog).findByRole('group', { name });
const option = (dialog: HTMLElement, name: RegExp) =>
  within(dialog).findByRole('checkbox', { name });
const names = (list: HTMLElement) =>
  within(list)
    .getAllByText(/^@/)
    .map(({ textContent }) => textContent);
const press = (user: User, dialog: HTMLElement, name: string) =>
  user.click(within(dialog).getByRole('button', { name }));

beforeEach(() => {
  mockVisibleClientRects();
  vi.mocked(getInviteCandidatesAction).mockResolvedValue(
    ok({ following: [friend, regular], invitedUserIds: [] }),
  );
  return () => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  };
});

describe('招待を送る', () => {
  it(
    'URL を知っている人だけの募集中の詳細で、主催者に「招待を送る」が出る',
    { meta: { criteria: ['sessions.invite.entry'] } },
    async () => {
      for (const viewerId of MANAGERS) {
        await openSessionDetail({ viewerId, session: createDetail(LINK_ONLY) });
        expect(inviteButton()).toBeVisible();
      }
    },
  );

  it('ほかの公開範囲・募集中でないとき・主催者でない人には出ない', async () => {
    for (const overrides of [
      { ...LINK_ONLY, visibility: 'PUBLIC' },
      { ...LINK_ONLY, visibility: 'FOLLOWERS_ONLY' },
      { ...LINK_ONLY, sessionPhase: 'PREPARATION' },
    ] as const) {
      await openAsManager(overrides);
      expect(inviteButton()).toBeNull();
    }
    await openSessionDetail({
      viewerId: player.userId,
      session: createDetail(LINK_ONLY),
    });
    expect(inviteButton()).toBeNull();
  });

  it(
    '開くと、検索する前はフォローしている人が候補に並ぶ',
    { meta: { criteria: ['sessions.invite.following-first'] } },
    async () => {
      const user = userEvent.setup();
      await openAsManager(LINK_ONLY);
      expect(getInviteCandidatesAction).not.toHaveBeenCalled();
      const dialog = await openInvite(user);
      expect(names(await group(dialog, 'フォロー中'))).toEqual([
        '@user-友だちの人',
        '@user-常連の人',
      ]);
      expect(getInviteCandidatesAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
      );
      expect(searchUsersAction).not.toHaveBeenCalled();
      expect(await option(dialog, /友だちの人/)).toBeEnabled();
      await waitFor(() => expect(searchField(dialog)).toHaveFocus());
    },
  );

  it(
    '2文字以上入れると、一致する利用者が候補に並び、消すとフォロー中の人に戻る',
    { meta: { criteria: ['sessions.invite.search'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(searchUsersAction).mockResolvedValue(ok([stranger]));
      await openAsManager(LINK_ONLY);
      const dialog = await openInvite(user);
      await group(dialog, 'フォロー中');
      await user.type(searchField(dialog), '初');
      expect(searchUsersAction).not.toHaveBeenCalled();
      await user.type(searchField(dialog), '対');
      expect(names(await group(dialog, '検索結果'))).toEqual([
        '@user-初対面の人',
      ]);
      expect(searchUsersAction).toHaveBeenCalledExactlyOnceWith('初対');
      expect(within(dialog).queryByText('フォロー中')).toBeNull();

      await user.clear(searchField(dialog));
      expect(await group(dialog, 'フォロー中')).toBeVisible();
    },
  );

  it(
    '参加中・申請中・招待済みの利用者と主催者は、フォロー中でも検索でも状態が添えられて選べない',
    { meta: { criteria: ['sessions.invite.status'] } },
    async () => {
      const user = userEvent.setup();
      const people = [
        toSummary(player.userId, 'プレイヤーの人'),
        toSummary(applicant.userId, '申請中の人'),
        toSummary(CREATOR_ID, '作成者の人'),
        friend,
        regular,
      ];
      vi.mocked(getInviteCandidatesAction).mockResolvedValue(
        ok({ following: people, invitedUserIds: [friend.user_id] }),
      );
      vi.mocked(searchUsersAction).mockResolvedValue(ok(people));
      await openAsManager(LINK_ONLY);
      const dialog = await openInvite(user);
      for (const list of ['フォロー中', '検索結果']) {
        if (list === '検索結果') await user.type(searchField(dialog), 'の人');
        await group(dialog, list);
        for (const name of [
          /プレイヤーの人.*参加中/,
          /申請中の人.*申請中/,
          /友だちの人.*招待済み/,
          /作成者の人.*主催者/,
        ])
          expect(await option(dialog, name)).toBeDisabled();
        const free = await option(dialog, /常連の人/);
        expect(free).toBeEnabled();
        expect(free).not.toHaveAccessibleName(/参加中|申請中|招待済み|主催者/);
      }
    },
  );

  it('GM に外された作成者は、GM がいる間は主催者でないので、選んで招待できる', async () => {
    const user = userEvent.setup();
    const creator = toSummary(CREATOR_ID, '作成者の人');
    vi.mocked(getInviteCandidatesAction).mockResolvedValue(
      ok({ following: [creator], invitedUserIds: [] }),
    );
    vi.mocked(inviteToSessionAction).mockResolvedValue(ok(1));
    await openSessionDetail({
      viewerId: gm.userId,
      session: createDetail({ ...LINK_ONLY, managerIds: [gm.userId] }),
    });
    const dialog = await openInvite(user);
    const checkbox = await option(dialog, /作成者の人/);
    expect(checkbox).not.toHaveAccessibleName(/主催者/);
    await user.click(checkbox);
    await press(user, dialog, '1人に送る');
    expect(await screen.findByText('1人に招待を送りました')).toBeVisible();
    expect(inviteToSessionAction).toHaveBeenCalledExactlyOnceWith(
      mockSession.gameSessionId,
      { userIds: [CREATOR_ID] },
      false,
    );
  });

  it('検索し直しても選んだ人は残り、もう一度押すと外れる', async () => {
    const user = userEvent.setup();
    vi.mocked(searchUsersAction).mockResolvedValue(ok([stranger]));
    await openAsManager(LINK_ONLY);
    const dialog = await openInvite(user);
    await user.click(await option(dialog, /友だちの人/));
    await user.type(searchField(dialog), '初対面');
    await user.click(await option(dialog, /初対面の人/));
    expect(names(await group(dialog, '選択中'))).toEqual(['@user-友だちの人']);
    expect(
      within(dialog).getByRole('button', { name: '2人に送る' }),
    ).toBeVisible();

    await user.click(await option(dialog, /友だちの人/));
    expect(within(dialog).queryByRole('group', { name: '選択中' })).toBeNull();
    expect(
      within(dialog).getByRole('button', { name: '1人に送る' }),
    ).toBeVisible();
  });

  it('「選択中」の人を外すと、残っている人へ、いなければ検索欄へフォーカスが移る', async () => {
    const user = userEvent.setup();
    vi.mocked(searchUsersAction).mockResolvedValue(ok([stranger]));
    await openAsManager(LINK_ONLY);
    const dialog = await openInvite(user);
    await user.click(await option(dialog, /友だちの人/));
    await user.click(await option(dialog, /常連の人/));
    await user.type(searchField(dialog), '初対面');
    await group(dialog, '検索結果');

    (await option(dialog, /常連の人/)).focus();
    await user.keyboard(' ');
    expect(await option(dialog, /友だちの人/)).toHaveFocus();
    await user.keyboard(' ');
    expect(within(dialog).queryByRole('group', { name: '選択中' })).toBeNull();
    expect(searchField(dialog)).toHaveFocus();
  });

  it('検索の結果が出るまでは、フォロー中の人を並べたままにする', async () => {
    const user = userEvent.setup();
    await openAsManager(LINK_ONLY);
    const dialog = await openInvite(user);
    await group(dialog, 'フォロー中');
    const { respond } = holdResponse(searchUsersAction);
    await user.type(searchField(dialog), '初対面');
    await waitFor(() => expect(searchUsersAction).toHaveBeenCalledOnce());
    expect(names(await group(dialog, 'フォロー中'))).toHaveLength(2);
    await respond(ok([stranger]));
    expect(names(await group(dialog, '検索結果'))).toEqual([
      '@user-初対面の人',
    ]);
  });

  it('誰も選ばずに送ろうとすると、選ぶよう伝えて送らない', async () => {
    const user = userEvent.setup();
    await openAsManager(LINK_ONLY);
    const dialog = await openInvite(user);
    await group(dialog, 'フォロー中');
    await press(user, dialog, '送る');
    const message = '招待する利用者を選んでください';
    const error = await within(dialog).findByText(message);
    expect(error).toBeVisible();
    // 候補が多くても見えるように、候補より上に出す
    expect(
      error.compareDocumentPosition(await group(dialog, 'フォロー中')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await waitFor(() => expect(searchField(dialog)).toHaveFocus());

    // 知らせが出ている間に画面が描き直されても、移したフォーカスを奪い返さない
    vi.mocked(searchUsersAction).mockResolvedValue(ok([friend]));
    await user.type(searchField(dialog), '友だち');
    const cancel = within(dialog).getByRole('button', { name: 'キャンセル' });
    cancel.focus();
    await group(dialog, '検索結果');
    expect(cancel).toHaveFocus();
    await user.click(await option(dialog, /友だちの人/));
    expect(within(dialog).queryByText(message)).toBeNull();
    expect(inviteToSessionAction).not.toHaveBeenCalled();
  });

  it(
    '50人までは送れ、51人を選んで送ろうとすると、上限を伝えて送らない',
    { meta: { criteria: ['sessions.invite.limit'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(getInviteCandidatesAction).mockResolvedValue(
        ok({
          following: Array.from({ length: 51 }, (_, index) =>
            toSummary(`user-${index}`, `友だち${index}`),
          ),
          invitedUserIds: [],
        }),
      );
      vi.mocked(inviteToSessionAction).mockResolvedValue(ok(50));
      await openAsManager(LINK_ONLY);
      const dialog = await openInvite(user);
      await group(dialog, 'フォロー中');
      for (const checkbox of within(dialog).getAllByRole('checkbox'))
        fireEvent.click(checkbox);
      await press(user, dialog, '51人に送る');
      expect(
        await within(dialog).findByText('1回に招待できるのは50人までです'),
      ).toBeVisible();
      expect(inviteToSessionAction).not.toHaveBeenCalled();

      await user.click(await option(dialog, /友だち50/));
      await press(user, dialog, '50人に送る');
      expect(await screen.findByText('50人に招待を送りました')).toBeVisible();
    },
  );

  it('選んだあとに招待済みと分かった人は、上限の人数に数えない', async () => {
    const user = userEvent.setup();
    const people = Array.from({ length: 51 }, (_, index) =>
      toSummary(
        `01HNEWC0MER0000000000001${String(index).padStart(2, '0')}`,
        `友だち${index}`,
      ),
    );
    vi.mocked(searchUsersAction).mockResolvedValue(ok(people));
    vi.mocked(inviteToSessionAction).mockResolvedValue(ok(50));
    const { respond } = holdResponse(getInviteCandidatesAction);
    await openAsManager(LINK_ONLY);
    const dialog = await openInvite(user);
    await user.type(searchField(dialog), '友だち');
    await group(dialog, '検索結果');
    for (const checkbox of within(dialog).getAllByRole('checkbox'))
      fireEvent.click(checkbox);
    await respond(
      ok({
        following: [],
        invitedUserIds: people.slice(50).map((p) => p.user_id),
      }),
    );
    await press(user, dialog, '50人に送る');
    expect(await screen.findByText('50人に招待を送りました')).toBeVisible();
    expect(vi.mocked(inviteToSessionAction).mock.calls[0]?.[1].userIds).toEqual(
      people.slice(0, 50).map((p) => p.user_id),
    );
  });

  it(
    '選んで送ると、送信中は押せなくなり、閉じて、招待を送った人数を伝える',
    {
      meta: {
        criteria: ['sessions.invite.done'],
        commonEvidence: ['session-invite-pending'],
      },
    },
    async () => {
      const user = userEvent.setup();
      await openAsManager(LINK_ONLY);
      const dialog = await openInvite(user);
      await user.click(await option(dialog, /友だちの人/));
      await user.click(await option(dialog, /常連の人/));
      const { respond } = holdResponse(inviteToSessionAction);
      await press(user, dialog, '2人に送る');
      await user.keyboard('{Escape}');
      await user.click(within(dialog).getByText('送っています...'));
      expect(dialog).toBeVisible();
      expect(inviteToSessionAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        { userIds: [friend.user_id, regular.user_id] },
        false,
      );
      expect(
        within(dialog).getByRole('button', { name: 'キャンセル' }),
      ).toBeDisabled();

      // 送るまでの間に1人が参加していたら、実際に送った人数を伝える
      await respond(ok(1));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(await screen.findByText('1人に招待を送りました')).toBeVisible();

      const reopened = await openInvite(user);
      expect(await option(reopened, /友だちの人/)).not.toBeChecked();
      expect(getInviteCandidatesAction).toHaveBeenCalledTimes(2);
    },
  );

  it(
    '送れなかったときは、開いたまま選んだ利用者を保ってエラーを出す',
    {
      meta: {
        criteria: ['sessions.invite.error'],
        commonEvidence: ['session-invite-failure'],
      },
    },
    async () => {
      const user = userEvent.setup();
      vi.mocked(inviteToSessionAction).mockResolvedValue(
        err({ message: FAILED }),
      );
      await openAsManager(LINK_ONLY);
      const dialog = await openInvite(user);
      await user.click(await option(dialog, /友だちの人/));
      await press(user, dialog, '1人に送る');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        FAILED,
      );
      expect(await option(dialog, /友だちの人/)).toBeChecked();
      expect(screen.queryByText(/招待を送りました/)).toBeNull();
    },
  );

  it(
    '応答を受け取れないと、開いたまま選択を保ち、結果が分からないことを伝える',
    { meta: { commonEvidence: ['session-invite-unknown'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(inviteToSessionAction).mockRejectedValue(
        new TypeError('Failed to fetch'),
      );
      await openAsManager(LINK_ONLY);
      const dialog = await openInvite(user);
      await user.click(await option(dialog, /友だちの人/));
      await press(user, dialog, '1人に送る');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'サーバーに接続できず、招待を送れたか確認できませんでした',
      );
      expect(document.body).not.toHaveTextContent('Failed to fetch');
      expect(await option(dialog, /友だちの人/)).toBeChecked();
    },
  );

  it(
    'フォロー中の人を読み込めないと、その場で伝え、検索はでき、読み込み直せる',
    {
      meta: {
        commonEvidence: [
          'session-invite-candidates',
          'session-invite-candidates-retry',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const message = 'フォロー中の人を読み込めませんでした';
      for (const { failOnce, detail } of [
        {
          failOnce: () =>
            vi
              .mocked(getInviteCandidatesAction)
              .mockRejectedValueOnce(new Error('offline')),
          detail: '',
        },
        ...['', UNAVAILABLE, UNREGISTERED].map((detail) => ({
          failOnce: () =>
            vi
              .mocked(getInviteCandidatesAction)
              .mockResolvedValueOnce(err({ message: `${message}${detail}` })),
          detail,
        })),
      ]) {
        failOnce();
        vi.mocked(searchUsersAction).mockResolvedValue(ok([stranger]));
        await openAsManager(LINK_ONLY);
        const dialog = await openInvite(user);
        const alert = await within(dialog).findByRole('alert');
        expect(alert).toHaveTextContent(`${message}${detail}再試行`);
        expect(alert).not.toHaveTextContent('offline');
        await user.type(searchField(dialog), '初対面');
        await user.click(await option(dialog, /初対面の人/));
        await user.clear(searchField(dialog));

        await press(user, dialog, '再試行');
        expect(await group(dialog, 'フォロー中')).toBeVisible();
        expect(within(dialog).queryByRole('alert')).toBeNull();
        expect(await option(dialog, /初対面の人/)).toBeChecked();
        expect(searchField(dialog)).toHaveFocus();
      }
    },
  );

  it(
    '検索に失敗すると、選んだ人と入力を残したまま伝え、同じ語で検索し直せる',
    {
      meta: {
        commonEvidence: [
          'session-invite-search',
          'session-invite-search-retry',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const message = '利用者を検索できませんでした';
      for (const { failOnce, detail } of [
        {
          failOnce: () =>
            vi
              .mocked(searchUsersAction)
              .mockRejectedValueOnce(new Error('offline')),
          detail: '',
        },
        ...[UNAVAILABLE, UNREGISTERED].map((detail) => ({
          failOnce: () =>
            vi
              .mocked(searchUsersAction)
              .mockResolvedValueOnce(err({ message: `${message}${detail}` })),
          detail,
        })),
      ]) {
        failOnce();
        await openAsManager(LINK_ONLY);
        const dialog = await openInvite(user);
        await user.click(await option(dialog, /友だちの人/));
        await user.type(searchField(dialog), '初対面');
        const alert = await within(dialog).findByRole('alert');
        expect(alert).toHaveTextContent(`${message}${detail}再試行`);
        expect(alert).not.toHaveTextContent('offline');
        expect(
          within(dialog).queryByText('一致する利用者がいません'),
        ).toBeNull();
        expect(searchField(dialog)).toHaveValue('初対面');

        vi.mocked(searchUsersAction).mockResolvedValue(ok([stranger]));
        await press(user, dialog, '再試行');
        expect(await option(dialog, /初対面の人/)).toBeEnabled();
        expect(searchUsersAction).toHaveBeenLastCalledWith('初対面');
        expect(within(dialog).queryByRole('alert')).toBeNull();
        expect(searchField(dialog)).toHaveFocus();
        expect(await option(dialog, /友だちの人/)).toBeChecked();
      }
    },
  );
});
