import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { searchUsersAction } from '../../memberSearch/actions';
import { mockSession } from '../__mocks__/detailMocks';
import { addParticipantAction, removeParticipantAction } from '../actions';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  applicant,
  CREATOR_ID,
  createDetail,
  createMember,
  gm,
  holdResponse,
  MANAGERS,
  NON_MANAGERS,
  openAsManager,
  openSessionDetail,
  player,
  region,
} from '@/__tests__/helpers/sessionDetail';
import { err, ok } from '@/types/result';

import type { SessionDetail } from '../../interface';
import type { UserSummary } from '../../memberSearch/actions';

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../actions', () => import('@/__tests__/helpers/sessionDetailActions'));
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

const FAILED = '参加者を外せませんでした';
const spectator = createMember('観戦の人', { participantType: 'SPECTATOR' });
const menuNames = () =>
  region('参加者')
    .queryAllByRole('button', { name: /の操作$/ })
    .map((button) => button.getAttribute('aria-label'));
const openAs = (
  viewerId: string | null,
  overrides: Partial<SessionDetail> = {},
) => openSessionDetail({ viewerId, session: createDetail(overrides) });
const openRemove = async (user: User, name: string) => {
  await user.click(screen.getByRole('button', { name: `${name}の操作` }));
  await user.click(
    await screen.findByRole('menuitem', { name: '参加者から外す' }),
  );
  return screen.findByRole('dialog', { name: `${name}さんを参加者から外す` });
};
const press = (user: User, dialog: HTMLElement, name: string) =>
  user.click(within(dialog).getByRole('button', { name }));
const messageField = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole('textbox', { name: `${name}さんへのメッセージ` });

beforeEach(() => {
  mockVisibleClientRects();
  return () => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  };
});

describe('参加者を外す', () => {
  it(
    '終了していないセッションでは、作成者を含む、自分以外の確定した参加者のカードのメニューから外せる',
    { meta: { criteria: ['sessions.participation.remove.entry-others'] } },
    async () => {
      const user = userEvent.setup();
      const creator = createMember('作成者の人', { userId: CREATOR_ID });
      const participants = [
        gm,
        player,
        spectator,
        creator,
        ...createDetail().participants.filter(
          ({ participantStatus }) => participantStatus !== 'CONFIRMED',
        ),
      ];
      for (const sessionPhase of [
        'RECRUITING',
        'PREPARATION',
        'IN_PROGRESS',
      ] as const) {
        await openAs(CREATOR_ID, { sessionPhase, participants });
        expect(menuNames()).toEqual([
          'GMの人の操作',
          'プレイヤーの人の操作',
          '観戦の人の操作',
        ]);
        await openAs(gm.userId, { sessionPhase, participants });
        expect(menuNames()).toEqual([
          'プレイヤーの人の操作',
          '作成者の人の操作',
          '観戦の人の操作',
        ]);
      }
      await user.click(
        screen.getByRole('button', { name: 'プレイヤーの人の操作' }),
      );
      expect(
        await screen.findByRole('menuitem', { name: '参加者から外す' }),
      ).toBeVisible();

      for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
        await openAs(CREATOR_ID, { sessionPhase, participants });
        expect(menuNames()).toEqual([]);
      }
    },
  );

  it('主催者でない利用者には、参加者のカードのメニューが出ない', async () => {
    for (const viewerId of MANAGERS) {
      await openAs(viewerId);
      expect(menuNames()).toContain('プレイヤーの人の操作');
    }
    for (const viewerId of NON_MANAGERS) {
      await openAs(viewerId);
      expect(menuNames()).toEqual([]);
    }
    // GM に外された作成者も、GM がいる間は主催者でない
    await openAs(CREATOR_ID, { managerIds: [gm.userId] });
    expect(menuNames()).toEqual([]);
  });

  it(
    'カードのメニューのボタンの名前で、どの参加者のメニューかが分かる',
    { meta: { criteria: ['sessions.participation.a11y.member-menu-names'] } },
    async () => {
      await openAsManager();
      for (const { user } of [gm, player]) {
        const card = region('参加者')
          .getByText(user.nickname ?? '')
          .closest('li');
        if (!card) throw new Error('参加者のカードがありません');
        expect(
          within(card).getByRole('button', { name: `${user.nickname}の操作` }),
        ).toBeVisible();
      }
    },
  );

  it(
    '確認ではメッセージの欄にフォーカスがあり、本人に通知されることが分かり、キャンセルすると外れない',
    { meta: { criteria: ['sessions.participation.remove.confirm'] } },
    async () => {
      const user = userEvent.setup();
      await openAsManager();
      const dialog = await openRemove(user, 'プレイヤーの人');
      const message = messageField(dialog, 'プレイヤーの人');
      await waitFor(() => expect(message).toHaveFocus());
      expect(message).not.toBeRequired();
      expect(message).toHaveAttribute('maxlength', '200');
      expect(within(dialog).getByText('本人に通知されます')).toBeVisible();
      expect(within(dialog).queryByText(/GMがいなくなります/)).toBeNull();

      await press(user, dialog, 'キャンセル');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(removeParticipantAction).not.toHaveBeenCalled();
      expect(region('参加者').getByText('プレイヤーの人')).toBeVisible();
    },
  );

  it(
    '外すと、保存中は押せなくなり、確認が閉じて参加者の欄と人数から消え、外したことを伝える',
    {
      meta: {
        criteria: ['sessions.participation.remove.done'],
        commonEvidence: ['session-remove-participant-pending'],
      },
    },
    async () => {
      const user = userEvent.setup();
      const page = await openAsManager();
      expect(region('参加者').getByText('2 / 5人')).toBeVisible();
      const dialog = await openRemove(user, 'プレイヤーの人');
      await user.type(
        messageField(dialog, 'プレイヤーの人'),
        '連絡が取れなかったため',
      );
      const { respond } = holdResponse(removeParticipantAction);
      await press(user, dialog, '外す');
      await user.keyboard('{Escape}');
      await user.click(within(dialog).getByText('外しています...'));
      expect(dialog).toBeVisible();
      expect(removeParticipantAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        player.userId,
        { message: '連絡が取れなかったため' },
        false,
      );
      expect(
        within(dialog).getByRole('button', { name: 'キャンセル' }),
      ).toBeDisabled();

      await respond(ok(undefined));
      await page.refresh({ participants: [gm] });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(
        await screen.findByText('プレイヤーの人さんを参加者から外しました'),
      ).toBeVisible();
      expect(region('参加者').queryByText('プレイヤーの人')).toBeNull();
      expect(region('参加者').getByText('1 / 5人')).toBeVisible();
      await waitFor(() =>
        expect(
          screen.getByRole('heading', { level: 2, name: '参加者' }),
        ).toHaveFocus(),
      );
    },
  );

  it(
    '1人だけの GM を外そうとすると GM がいなくなることを伝え、ほかにも GM がいれば伝えない',
    {
      meta: { criteria: ['sessions.participation.remove.last-keeper-warning'] },
    },
    async () => {
      const user = userEvent.setup();
      await openAs(CREATOR_ID);
      const dialog = await openRemove(user, 'GMの人');
      expect(within(dialog).getByText('GMがいなくなります。')).toBeVisible();
      expect(
        within(dialog).getByRole('button', { name: '外す' }),
      ).toHaveAccessibleDescription(/GMがいなくなります/);

      const keeperOf = (
        nickname: string,
        overrides: Parameters<typeof createMember>[1] = {},
      ) => createMember(nickname, { participantType: 'KEEPER', ...overrides });
      // GM の枠の申請中の人は、まだ GM ではない
      await openAs(CREATOR_ID, {
        participants: [
          gm,
          keeperOf('GM枠に申請中の人', { participantStatus: 'PENDING' }),
        ],
      });
      expect(
        within(await openRemove(user, 'GMの人')).getByText(
          'GMがいなくなります。',
        ),
      ).toBeVisible();

      for (const name of ['GMの人', '2人目のGMの人']) {
        await openAs(CREATOR_ID, {
          participants: [gm, keeperOf('2人目のGMの人')],
        });
        expect(
          within(await openRemove(user, name)).queryByText(
            /GMがいなくなります/,
          ),
          name,
        ).toBeNull();
      }
    },
  );

  it(
    'GM が作成者を外そうとすると、GM がいる間は管理もできなくなることを伝える',
    { meta: { criteria: ['sessions.participation.remove.creator-note'] } },
    async () => {
      const user = userEvent.setup();
      const note =
        '作成者の人さんは、GMがいる間はセッションの管理もできなくなります。';
      const creator = createMember('作成者の人', { userId: CREATOR_ID });
      await openAs(gm.userId, { participants: [gm, player, creator] });
      const dialog = await openRemove(user, '作成者の人');
      expect(within(dialog).getByText(note)).toBeVisible();
      expect(
        within(dialog).getByRole('button', { name: '外す' }),
      ).toHaveAccessibleDescription(new RegExp(note));
      // 開いたときにフォーカスが入る欄でも、注意が読み上げられる
      expect(within(dialog).getByRole('textbox')).toHaveAccessibleDescription(
        new RegExp(note),
      );

      await openAs(gm.userId, { participants: [gm, player, creator] });
      expect(
        within(await openRemove(user, 'プレイヤーの人')).queryByText(note),
      ).toBeNull();
    },
  );

  it(
    '外せなかったときは、確認を開いたまま入力を保ってエラーを出し、その人は参加者の欄に残る',
    {
      meta: {
        criteria: ['sessions.participation.error.remove'],
        commonEvidence: ['session-remove-participant-failure'],
      },
    },
    async () => {
      const user = userEvent.setup();
      vi.mocked(removeParticipantAction).mockResolvedValue(
        err({ message: FAILED }),
      );
      await openAsManager();
      const dialog = await openRemove(user, 'プレイヤーの人');
      await user.type(messageField(dialog, 'プレイヤーの人'), 'ごめんなさい');
      await press(user, dialog, '外す');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        FAILED,
      );
      expect(messageField(dialog, 'プレイヤーの人')).toHaveValue(
        'ごめんなさい',
      );
      expect(
        screen.queryByText('プレイヤーの人さんを参加者から外しました'),
      ).toBeNull();
      await press(user, dialog, 'キャンセル');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(region('参加者').getByText('プレイヤーの人')).toBeVisible();

      const reopened = await openRemove(user, 'プレイヤーの人');
      expect(messageField(reopened, 'プレイヤーの人')).toHaveValue('');
      expect(within(reopened).queryByRole('alert')).toBeNull();
    },
  );

  it(
    '応答を受け取れないと、開いたまま入力を保ち、結果が分からないことを伝える',
    { meta: { commonEvidence: ['session-remove-participant-unknown'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(removeParticipantAction).mockRejectedValue(
        new TypeError('Failed to fetch'),
      );
      await openAsManager();
      const dialog = await openRemove(user, 'プレイヤーの人');
      await user.type(messageField(dialog, 'プレイヤーの人'), 'ごめんなさい');
      await press(user, dialog, '外す');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'サーバーに接続できず、参加者を外せたか確認できませんでした',
      );
      expect(document.body).not.toHaveTextContent('Failed to fetch');
      expect(messageField(dialog, 'プレイヤーの人')).toHaveValue(
        'ごめんなさい',
      );
    },
  );
});

const ADD_FAILED = '参加者を追加できませんでした';
const SEAT_FULL = '満席 1 / 1';
const toSummary = (userId: string, nickname: string): UserSummary => ({
  user_id: userId,
  user_name: `user-${nickname}`,
  nickname,
  image: null,
});
const newcomer = toSummary('01HNEWC0MER000000000000001', '代役の人');
const addButton = () =>
  region('参加者').queryByRole('button', { name: '参加者を追加' });
const openAdd = async (user: User) => {
  await user.click(screen.getByRole('button', { name: '参加者を追加' }));
  return screen.findByRole('dialog', { name: '参加者を追加' });
};
const searchField = (dialog: HTMLElement) =>
  within(dialog).getByRole('textbox', { name: '利用者を探す' });
const candidates = (dialog: HTMLElement) =>
  within(within(dialog).getByRole('radiogroup', { name: '候補' }));
const seatOption = (dialog: HTMLElement, name: string) =>
  within(
    within(dialog).getByRole('radiogroup', { name: '参加の枠' }),
  ).getByRole('radio', { name });
const selectNewcomer = async (user: User, dialog: HTMLElement) => {
  vi.mocked(searchUsersAction).mockResolvedValue(ok([newcomer]));
  await user.type(searchField(dialog), '代役');
  await user.click(
    await within(dialog).findByRole('radio', { name: /代役の人/ }),
  );
};

describe('参加者を追加する', () => {
  it(
    '終了していないセッションの参加者の欄に「参加者を追加」が出る',
    { meta: { criteria: ['sessions.participation.add.entry'] } },
    async () => {
      for (const viewerId of MANAGERS) {
        for (const sessionPhase of [
          'RECRUITING',
          'PREPARATION',
          'IN_PROGRESS',
        ] as const) {
          await openAs(viewerId, { sessionPhase });
          expect(addButton()).toBeVisible();
        }
        for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
          await openAs(viewerId, { sessionPhase });
          expect(addButton()).toBeNull();
        }
      }
    },
  );

  it(
    '参加者を変える操作は、主催者にだけ出る',
    {
      meta: {
        criteria: [
          'sessions.participation.access.member-controls-manager-only',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      for (const viewerId of MANAGERS) {
        await openAs(viewerId);
        expect(addButton()).toBeVisible();
        await user.click(
          screen.getByRole('button', { name: 'プレイヤーの人の操作' }),
        );
        expect(
          await screen.findByRole('menuitem', { name: '参加者から外す' }),
        ).toBeVisible();
      }
      for (const viewerId of NON_MANAGERS) {
        await openAs(viewerId);
        expect(addButton()).toBeNull();
        expect(menuNames()).toEqual([]);
      }
    },
  );

  it(
    '2文字以上入れると、一致する利用者が候補に並ぶ',
    { meta: { criteria: ['sessions.participation.add.search'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(searchUsersAction).mockResolvedValue(ok([newcomer]));
      await openAsManager();
      const dialog = await openAdd(user);
      await waitFor(() => expect(searchField(dialog)).toHaveFocus());
      await user.type(searchField(dialog), '代');
      expect(searchUsersAction).not.toHaveBeenCalled();
      await user.type(searchField(dialog), '役');
      expect(
        await within(dialog).findByRole('radio', { name: /代役の人/ }),
      ).toBeEnabled();
      expect(searchUsersAction).toHaveBeenCalledExactlyOnceWith('代役');
      expect(candidates(dialog).getByText('@user-代役の人')).toBeVisible();
      expect(within(dialog).getByRole('status')).toHaveTextContent(
        '候補が1人います',
      );
    },
  );

  it(
    '一致する利用者がいないと、いないことを伝える',
    { meta: { criteria: ['sessions.participation.add.search-empty'] } },
    async () => {
      const user = userEvent.setup();
      const { respond } = holdResponse(searchUsersAction);
      await openAsManager();
      const dialog = await openAdd(user);
      const empty = '一致する利用者がいません';
      await user.type(searchField(dialog), '代役');
      await waitFor(() => expect(searchUsersAction).toHaveBeenCalledOnce());
      expect(within(dialog).queryByText(empty)).toBeNull();
      await respond(ok([]));
      expect(await within(dialog).findByText(empty)).toBeVisible();
      await user.clear(searchField(dialog));
      expect(within(dialog).queryByText(empty)).toBeNull();
    },
  );

  it(
    '参加中と申請中の利用者は、状態が添えられて選べない',
    { meta: { criteria: ['sessions.participation.add.search-status'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(searchUsersAction).mockResolvedValue(
        ok([
          toSummary(player.userId, 'プレイヤーの人'),
          toSummary(applicant.userId, '申請中の人'),
          newcomer,
        ]),
      );
      await openAsManager();
      const dialog = await openAdd(user);
      await user.type(searchField(dialog), 'の人');
      expect(
        await within(dialog).findByRole('radio', {
          name: /プレイヤーの人.*参加中/,
        }),
      ).toBeDisabled();
      expect(
        candidates(dialog).getByRole('radio', { name: /申請中の人.*申請中/ }),
      ).toBeDisabled();
      const free = candidates(dialog).getByRole('radio', { name: /代役の人/ });
      expect(free).toBeEnabled();
      expect(free).not.toHaveAccessibleName(/参加中|申請中/);
    },
  );

  it(
    '参加の枠はプレイヤーと観戦者で、GM がいなければ GM も選べる',
    { meta: { criteria: ['sessions.participation.add.role'] } },
    async () => {
      const user = userEvent.setup();
      for (const { overrides, names } of [
        { overrides: {}, names: ['プレイヤー', '観戦者'] },
        {
          overrides: { keeperId: null, keeper: null, participants: [player] },
          names: ['GM', 'プレイヤー', '観戦者'],
        },
      ]) {
        await openAs(CREATOR_ID, overrides);
        const dialog = await openAdd(user);
        await selectNewcomer(user, dialog);
        for (const name of names) {
          await user.click(seatOption(dialog, name));
          expect(seatOption(dialog, name)).toBeChecked();
        }
        expect(
          within(
            within(dialog).getByRole('radiogroup', { name: '参加の枠' }),
          ).getAllByRole('radio'),
        ).toHaveLength(names.length);
      }
    },
  );

  it('利用者を選ばずに追加しようとすると、選ぶよう伝え、入力を変えると選択が外れる', async () => {
    const user = userEvent.setup();
    await openAsManager();
    const dialog = await openAdd(user);
    await press(user, dialog, '参加を確定');
    expect(
      await within(dialog).findByText('追加する利用者を選んでください'),
    ).toBeVisible();
    await waitFor(() => expect(searchField(dialog)).toHaveFocus());

    await selectNewcomer(user, dialog);
    expect(
      within(dialog).queryByText('追加する利用者を選んでください'),
    ).toBeNull();
    await user.type(searchField(dialog), 'の');
    await waitFor(() =>
      expect(searchUsersAction).toHaveBeenLastCalledWith('代役の'),
    );
    expect(
      await within(dialog).findByRole('radio', { name: /代役の人/ }),
    ).not.toBeChecked();
    await press(user, dialog, '参加を確定');
    expect(
      await within(dialog).findByText('追加する利用者を選んでください'),
    ).toBeVisible();
    expect(addParticipantAction).not.toHaveBeenCalled();
  });

  it(
    '追加すると、保存中は押せなくなり、閉じて参加者の欄に加わり、追加したことを伝える',
    {
      meta: {
        criteria: ['sessions.participation.add.confirm-done'],
        commonEvidence: ['session-add-participant-pending'],
      },
    },
    async () => {
      const user = userEvent.setup();
      const page = await openAsManager();
      const dialog = await openAdd(user);
      await selectNewcomer(user, dialog);
      await user.click(seatOption(dialog, '観戦者'));
      const { respond } = holdResponse(addParticipantAction);
      await press(user, dialog, '参加を確定');
      await user.keyboard('{Escape}');
      await user.click(within(dialog).getByText('追加しています...'));
      expect(dialog).toBeVisible();
      expect(addParticipantAction).toHaveBeenCalledExactlyOnceWith(
        mockSession.gameSessionId,
        { userId: newcomer.user_id, participantType: 'SPECTATOR' },
        false,
      );
      expect(
        within(dialog).getByRole('button', { name: 'キャンセル' }),
      ).toBeDisabled();

      await respond(ok(undefined));
      await page.refresh({
        participants: [
          gm,
          player,
          createMember('代役の人', { participantType: 'SPECTATOR' }),
        ],
      });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(
        await screen.findByText('代役の人さんを参加者に追加しました'),
      ).toBeVisible();
      expect(region('参加者').getByText('代役の人')).toBeVisible();
      await waitFor(() => expect(addButton()).toHaveFocus());

      const reopened = await openAdd(user);
      expect(searchField(reopened)).toHaveValue('');
      expect(
        within(reopened).queryByRole('radio', { name: /代役/ }),
      ).toBeNull();
    },
  );

  it(
    'プレイヤーの席が埋まっていると、プレイヤーを選べず、参加上限を変える欄へ移れる',
    {
      meta: {
        criteria: [
          'sessions.participation.add.full-badge',
          'sessions.participation.add.raise-max',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      for (const { maxParticipantCount, remainingSeatCount, isFull } of [
        { maxParticipantCount: 1, remainingSeatCount: 0, isFull: true },
        { maxParticipantCount: 2, remainingSeatCount: 1, isFull: false },
        { maxParticipantCount: 0, remainingSeatCount: 0, isFull: false },
      ]) {
        await openAs(CREATOR_ID, { maxParticipantCount, remainingSeatCount });
        const dialog = await openAdd(user);
        const seat = seatOption(dialog, 'プレイヤー');
        if (isFull) {
          expect(seat).toBeDisabled();
          expect(seat).not.toBeChecked();
          expect(seatOption(dialog, '観戦者')).toBeChecked();
          expect(seat).toHaveAccessibleDescription(SEAT_FULL);
          await press(user, dialog, '参加上限を変更');
          await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
          const capacity = await region('基本情報').findByRole('spinbutton', {
            name: '参加上限の人数',
          });
          expect(capacity).toHaveValue('1');
          await waitFor(() => expect(capacity).toHaveFocus());
        } else {
          expect(seat).toBeChecked();
          expect(within(dialog).queryByText(SEAT_FULL)).toBeNull();
        }
      }
    },
  );

  it(
    '追加できなかったときは、開いたまま選んだ利用者と枠を保ってエラーを出す',
    {
      meta: {
        criteria: ['sessions.participation.error.add'],
        commonEvidence: ['session-add-participant-failure'],
      },
    },
    async () => {
      const user = userEvent.setup();
      vi.mocked(addParticipantAction).mockResolvedValue(
        err({ message: ADD_FAILED }),
      );
      await openAsManager();
      const dialog = await openAdd(user);
      await selectNewcomer(user, dialog);
      await user.click(seatOption(dialog, '観戦者'));
      await press(user, dialog, '参加を確定');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        ADD_FAILED,
      );
      expect(
        candidates(dialog).getByRole('radio', { name: /代役の人/ }),
      ).toBeChecked();
      expect(seatOption(dialog, '観戦者')).toBeChecked();
      expect(
        screen.queryByText('代役の人さんを参加者に追加しました'),
      ).toBeNull();
    },
  );

  it(
    '追加の応答を受け取れないと、開いたまま選択を保ち、結果が分からないことを伝える',
    { meta: { commonEvidence: ['session-add-participant-unknown'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(addParticipantAction).mockRejectedValue(
        new TypeError('Failed to fetch'),
      );
      await openAsManager();
      const dialog = await openAdd(user);
      await selectNewcomer(user, dialog);
      await press(user, dialog, '参加を確定');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'サーバーに接続できず、参加者を追加できたか確認できませんでした',
      );
      expect(document.body).not.toHaveTextContent('Failed to fetch');
      expect(
        candidates(dialog).getByRole('radio', { name: /代役の人/ }),
      ).toBeChecked();
    },
  );

  it(
    '検索に失敗すると、検索欄の近くで伝え、入力を残したまま同じ語で検索し直せる',
    {
      meta: {
        criteria: ['sessions.participation.error.add-search'],
        commonEvidence: [
          'session-add-participant-search',
          'session-add-participant-search-retry',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const unavailable = '。利用者を確認できませんでした';
      const unregistered =
        '。プロフィールが未登録です。登録してから、もう一度お試しください';
      for (const { failOnce, detail } of [
        {
          failOnce: () =>
            vi
              .mocked(searchUsersAction)
              .mockRejectedValueOnce(new Error('offline')),
          detail: '',
        },
        ...[unavailable, unregistered].map((detail) => ({
          failOnce: () =>
            vi
              .mocked(searchUsersAction)
              .mockResolvedValueOnce(
                err({ message: `利用者を検索できませんでした${detail}` }),
              ),
          detail,
        })),
      ]) {
        failOnce();
        await openAsManager();
        const dialog = await openAdd(user);
        await user.type(searchField(dialog), '代役');
        const alert = await within(dialog).findByRole('alert');
        expect(searchField(dialog).closest('form')).toContainElement(alert);
        expect(alert).toHaveTextContent(
          `利用者を検索できませんでした${detail}再試行`,
        );
        expect(alert).not.toHaveTextContent('offline');
        expect(
          within(dialog).queryByText('一致する利用者がいません'),
        ).toBeNull();
        expect(searchField(dialog)).toHaveValue('代役');

        vi.mocked(searchUsersAction).mockResolvedValue(ok([newcomer]));
        await press(user, dialog, '再試行');
        expect(
          await within(dialog).findByRole('radio', { name: /代役の人/ }),
        ).toBeEnabled();
        expect(searchUsersAction).toHaveBeenLastCalledWith('代役');
        expect(within(dialog).queryByRole('alert')).toBeNull();
        expect(searchField(dialog)).toHaveFocus();
      }
    },
  );
});
