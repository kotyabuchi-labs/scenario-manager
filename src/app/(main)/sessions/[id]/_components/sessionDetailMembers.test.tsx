import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import { removeParticipantAction } from '../actions';

import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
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

vi.mock('@/context', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../actions', () => import('@/__tests__/helpers/sessionDetailActions'));
vi.mock('../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../adapter')>()),
  getAllSystems: vi.fn(),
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
    '終了していないセッションでは、自分と作成者を除く確定した参加者のカードのメニューから外せる',
    { meta: { criteria: ['sessions.participation.remove.entry'] } },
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
        expect(menuNames()).toEqual(['プレイヤーの人の操作', '観戦の人の操作']);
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
      expect(
        within(dialog).getByText(
          'メッセージを書かなくても、外したことは本人に通知されます。',
        ),
      ).toBeVisible();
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
    '作成者が GM を外そうとすると、GM がいなくなることを伝える',
    { meta: { criteria: ['sessions.participation.remove.keeper-warning'] } },
    async () => {
      const user = userEvent.setup();
      await openAs(CREATOR_ID);
      const dialog = await openRemove(user, 'GMの人');
      expect(within(dialog).getByText('GMがいなくなります。')).toBeVisible();
      expect(
        within(dialog).getByRole('button', { name: '外す' }),
      ).toHaveAccessibleDescription(/GMがいなくなります/);
    },
  );

  it('GM の枠で参加していても、セッションの GM でない人を外すときは伝えない', async () => {
    const user = userEvent.setup();
    const secondKeeper = createMember('2人目のGM枠の人', {
      participantType: 'KEEPER',
    });
    await openAs(CREATOR_ID, { participants: [gm, secondKeeper] });
    const dialog = await openRemove(user, '2人目のGM枠の人');
    expect(within(dialog).queryByText('GMがいなくなります。')).toBeNull();
  });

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
        '結果を確認できませんでした。ページを再読み込みして、参加者を確かめてください',
      );
      expect(document.body).not.toHaveTextContent('Failed to fetch');
      expect(messageField(dialog, 'プレイヤーの人')).toHaveValue(
        'ごめんなさい',
      );
    },
  );
});
