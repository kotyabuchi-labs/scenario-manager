import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import {
  applyToSessionAction,
  cancelApplicationAction,
  withdrawFromSessionAction,
} from '../actions';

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
  openSessionDetail,
  player,
  region,
} from '@/__tests__/helpers/sessionDetail';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { AUTH_RETURN_TO_KEY } from '@/lib/authReturnTo';
import { err, ok } from '@/types/result';

import type { SessionDetail } from '../../interface';

const { useAuth, signInWithOAuth } = vi.hoisted(() => ({
  useAuth: vi.fn(),
  signInWithOAuth: vi.fn(),
}));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signInWithOAuth } }),
}));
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

const { gameSessionId: id } = mockSession;
const OUTSIDER_ID = 'id-無関係の人';
const FAILED = '保存に失敗しました';
const PHASES_NOT_RECRUITING = [
  'PREPARATION',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;

const openAs = (
  viewerId: string | null,
  overrides: Partial<SessionDetail> = {},
) => openSessionDetail({ viewerId, session: createDetail(overrides) });
const applyButton = () => screen.queryByRole('button', { name: '参加申請' });
const openApply = async (user: User) => {
  await user.click(screen.getByRole('button', { name: '参加申請' }));
  return screen.findByRole('dialog', { name: 'セッションに参加申請' });
};
const openCancel = async (user: User) => {
  await user.click(
    region('承認待ち').getByRole('button', { name: '申請取り消し' }),
  );
  return screen.findByRole('alertdialog', {
    name: '参加申請を取り消しますか？',
  });
};
const openWithdraw = async (user: User) => {
  await user.click(
    region('参加中のセッション').getByRole('button', { name: '辞退する' }),
  );
  return screen.findByRole('dialog', { name: 'セッションから辞退しますか？' });
};
const press = (user: User, dialog: HTMLElement, name: string) =>
  user.click(within(dialog).getByRole('button', { name }));
const reasonField = (dialog: HTMLElement) =>
  within(dialog).getByRole('textbox', { name: '辞退の理由' });

beforeEach(() => {
  mockVisibleClientRects();
  useAuth.mockReturnValue({ isAuthenticated: false, isNewUser: false });
  signInWithOAuth.mockResolvedValue({ data: { url: null }, error: null });
  return () => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    window.sessionStorage.clear();
  };
});

describe('参加申請', () => {
  it(
    '募集中の「参加申請」は、参加も申請もしていない人にだけ出る',
    {
      meta: {
        criteria: [
          'sessions.participation.apply.entry',
          'sessions.participation.apply.entry-not-recruiting',
        ],
      },
    },
    async () => {
      for (const viewerId of [OUTSIDER_ID, null]) {
        await openAs(viewerId, { sessionPhase: 'RECRUITING' });
        expect(applyButton()).toBeEnabled();
        for (const sessionPhase of PHASES_NOT_RECRUITING) {
          await openAs(viewerId, { sessionPhase });
          expect(applyButton()).toBeNull();
        }
      }
      for (const viewerId of [...MANAGERS, player.userId, applicant.userId]) {
        await openAs(viewerId, { sessionPhase: 'RECRUITING' });
        expect(applyButton()).toBeNull();
      }
    },
  );

  it(
    '未ログインで「参加申請」を押すと案内が開き、続けると同じ詳細へ戻るログインが始まる',
    {
      meta: {
        criteria: ['sessions.participation.access.guest-apply-prompts-login'],
      },
    },
    async () => {
      // ログインのあとに戻る先は、始めたときの URL から決まる。
      window.history.replaceState(null, '', `/sessions/${id}`);
      onTestFinished(() => window.history.replaceState(null, '', '/'));
      const user = userEvent.setup();
      await openSessionDetail({ viewerId: null, Wrapper: AuthPromptProvider });
      await user.click(screen.getByRole('button', { name: '参加申請' }));

      const prompt = await screen.findByRole('dialog', {
        name: 'ログイン / 新規登録',
      });
      expect(prompt).toHaveAccessibleDescription(
        '参加申請にはログインが必要です。',
      );
      expect(
        screen.queryByRole('dialog', { name: 'セッションに参加申請' }),
      ).toBeNull();
      await press(user, prompt, 'Discordで続ける');
      expect(signInWithOAuth).toHaveBeenCalledTimes(1);
      expect(window.sessionStorage.getItem(AUTH_RETURN_TO_KEY)).toBe(
        `/sessions/${id}`,
      );
    },
  );

  it(
    'GM が決まっているかで選べる枠が変わり、枠の説明が読み上げられる',
    {
      meta: {
        criteria: [
          'sessions.participation.apply.type-with-keeper',
          'sessions.participation.apply.type-without-keeper',
          'sessions.participation.a11y.type-radio',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const playerAndSpectator = [
        ['プレイヤーとして参加', ''],
        ['観戦者として参加', '参加人数に含まれません'],
      ] as const;
      const cases = [
        { keeper: createDetail().keeper, types: playerAndSpectator },
        {
          keeper: null,
          types: [['GMとして参加', ''], ...playerAndSpectator] as const,
        },
      ];
      for (const { keeper, types } of cases) {
        await openAs(OUTSIDER_ID, {
          keeper,
          keeperId: keeper?.userId ?? null,
        });
        const group = within(await openApply(user)).getByRole('radiogroup', {
          name: '参加タイプ',
        });
        const radios = within(group).getAllByRole('radio');
        expect(radios).toHaveLength(types.length);
        for (const [index, [name, description]] of types.entries()) {
          expect(radios[index]).toHaveAccessibleName(name);
          expect(radios[index]).toHaveAccessibleDescription(description);
        }
      }
    },
  );

  it(
    'ダイアログにシナリオ名・参加者の人数・日程が出て、シナリオが未定なら名前を出さない',
    { meta: { criteria: ['sessions.participation.apply.dialog-summary'] } },
    async () => {
      const user = userEvent.setup();
      const { scenario } = createDetail();
      if (!scenario) throw new Error('シナリオの決まったセッションが必要です');
      await openAs(OUTSIDER_ID, { schedulePhase: 'ADJUSTING' });
      const dialog = await openApply(user);
      expect(within(dialog).getByText(scenario.name)).toBeVisible();
      // 申請中の人は数えない（GM とプレイヤーの2人）
      expect(within(dialog).getByText('現2人 ・ 日程調整中')).toBeVisible();

      await openAs(OUTSIDER_ID, {
        scenario: null,
        participants: [gm, player, createMember('もう1人')],
        schedulePhase: 'ADJUSTING',
      });
      const undecided = await openApply(user);
      expect(within(undecided).queryByText(scenario.name)).toBeNull();
      expect(within(undecided).getByText('現3人 ・ 日程調整中')).toBeVisible();

      await openAs(OUTSIDER_ID, {
        schedulePhase: 'CONFIRMED',
        scheduleTimeBlocks: [
          {
            gameScheduleTimeBlockId: 'block-1',
            sessionId: createDetail().gameSessionId,
            startAt: '2030-05-01T20:00:00+09:00',
            endAt: '2030-05-01T23:00:00+09:00',
            blockOrder: 1,
            createdAt: '2026-03-10T10:00:00Z',
            updatedAt: '2026-03-10T10:00:00Z',
            createdBy: gm.userId,
          },
        ],
      });
      const scheduled = await openApply(user);
      expect(
        within(scheduled).getByText('現2人 ・ 5月1日（水）20:00〜23:00'),
      ).toBeVisible();
    },
  );

  it(
    '枠を選んで送ると、ダイアログが閉じて操作カードが「承認待ち」に変わる',
    { meta: { criteria: ['sessions.participation.apply.submit'] } },
    async () => {
      const user = userEvent.setup();
      const detail = await openAs(OUTSIDER_ID);
      vi.mocked(applyToSessionAction).mockImplementation(async () => {
        await detail.refresh({
          participants: [
            gm,
            createMember('無関係の人', {
              participantType: 'SPECTATOR',
              participantStatus: 'PENDING',
              approvedAt: null,
            }),
          ],
        });
        return ok(undefined);
      });
      const dialog = await openApply(user);
      await user.click(
        within(dialog).getByRole('radio', { name: '観戦者として参加' }),
      );
      await user.type(
        within(dialog).getByRole('textbox', { name: '一言メッセージ' }),
        'よろしく',
      );
      await press(user, dialog, '申請を送る');

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(applyToSessionAction).toHaveBeenCalledExactlyOnceWith(
        id,
        {
          participantType: 'SPECTATOR',
          applicationMessage: 'よろしく',
        },
        false,
      );
      expect(
        region('承認待ち').getByRole('button', { name: '申請取り消し' }),
      ).toBeVisible();
      expect(applyButton()).toBeNull();
    },
  );

  it(
    '申請に失敗すると、選んだ枠と一言メッセージを残したままエラーを出す',
    { meta: { criteria: ['sessions.participation.error.apply'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(applyToSessionAction).mockResolvedValue(
        err({ message: FAILED }),
      );
      await openAs(OUTSIDER_ID);
      const dialog = await openApply(user);
      const type = within(dialog).getByRole('radio', {
        name: '観戦者として参加',
      });
      const message = within(dialog).getByRole('textbox', {
        name: '一言メッセージ',
      });
      await user.click(type);
      await user.type(message, 'よろしく');
      await press(user, dialog, '申請を送る');

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        FAILED,
      );
      expect(dialog).toBeVisible();
      expect(type).toBeChecked();
      expect(message).toHaveValue('よろしく');
    },
  );
});

describe('残りの席', () => {
  it(
    '参加していない人の操作カードに、残りの席か満席を出す',
    { meta: { criteria: ['sessions.participation.apply.seats-left'] } },
    async () => {
      // GM と観戦者は席を使わない。確定したプレイヤーは1人だけ
      const spectator = createMember('観戦の人', {
        participantType: 'SPECTATOR',
      });
      const participants = [gm, player, spectator, applicant];
      for (const viewerId of [OUTSIDER_ID, null]) {
        await openAs(viewerId, {
          participants,
          maxParticipantCount: 2,
          remainingSeatCount: 1,
        });
        expect(
          region('参加を申請する').getByText('あと1人募集中'),
        ).toBeVisible();

        await openAs(viewerId, {
          participants,
          maxParticipantCount: 1,
          remainingSeatCount: 0,
        });
        expect(region('参加を申請する').getByText('満席')).toBeVisible();

        await openAs(viewerId, {
          participants,
          maxParticipantCount: 0,
          remainingSeatCount: 0,
        });
        expect(
          region('参加を申請する').queryByText(/人募集中|満席/),
        ).toBeNull();
      }
    },
  );
});

describe('申請の取り消し', () => {
  it(
    '申請中の本人だけが確認を挟んで取り消せ、取り消すと申請前の表示に戻る',
    {
      meta: {
        criteria: [
          'sessions.participation.cancel.entry',
          'sessions.participation.cancel.confirm',
          'sessions.participation.a11y.cancel-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      for (const viewerId of [
        ...MANAGERS,
        ...NON_MANAGERS.filter((viewer) => viewer !== applicant.userId),
      ]) {
        await openAs(viewerId);
        expect(
          screen.queryByRole('button', { name: '申請取り消し' }),
        ).toBeNull();
      }

      const detail = await openAs(applicant.userId);
      vi.mocked(cancelApplicationAction).mockImplementation(async () => {
        await detail.refresh({ participants: [gm, player] });
        return ok(undefined);
      });
      const dialog = await openCancel(user);
      await waitFor(() =>
        expect(
          within(dialog).getByRole('button', { name: '戻る' }),
        ).toHaveFocus(),
      );
      expect(cancelApplicationAction).not.toHaveBeenCalled();
      await press(user, dialog, '申請を取り消す');

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(cancelApplicationAction).toHaveBeenCalledExactlyOnceWith(
        id,
        {},
        false,
      );
      expect(screen.queryByRole('region', { name: '承認待ち' })).toBeNull();
      expect(applyButton()).toBeEnabled();
    },
  );

  it(
    '取り消しに失敗すると、確認の中にエラーを出し、申請中のまま表示する',
    { meta: { criteria: ['sessions.participation.error.cancel'] } },
    async () => {
      const user = userEvent.setup();
      vi.mocked(cancelApplicationAction).mockResolvedValue(
        err({ message: FAILED }),
      );
      await openAs(applicant.userId);
      const dialog = await openCancel(user);
      await press(user, dialog, '申請を取り消す');

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        FAILED,
      );
      await press(user, dialog, '戻る');
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(
        region('承認待ち').getByRole('button', { name: '申請取り消し' }),
      ).toBeEnabled();
    },
  );
});

describe('辞退', () => {
  it(
    '「辞退する」は、募集中・準備中・進行中に、確定した参加者にだけ出る',
    { meta: { criteria: ['sessions.participation.withdraw.entry'] } },
    async () => {
      const withdraw = () => screen.queryByRole('button', { name: '辞退する' });
      for (const schedulePhase of ['ADJUSTING', 'CONFIRMED'] as const) {
        for (const sessionPhase of [
          'RECRUITING',
          'PREPARATION',
          'IN_PROGRESS',
        ] as const) {
          await openAs(player.userId, { sessionPhase, schedulePhase });
          expect(
            region('参加中のセッション').getByRole('button', {
              name: '辞退する',
            }),
          ).toBeEnabled();
          for (const viewerId of [applicant.userId, OUTSIDER_ID, null]) {
            await openAs(viewerId, { sessionPhase, schedulePhase });
            expect(withdraw()).toBeNull();
          }
        }
        for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
          await openAs(player.userId, { sessionPhase, schedulePhase });
          expect(withdraw()).toBeNull();
        }
      }
    },
  );

  it(
    '参加している GM の操作のメニューにだけ辞退が出て、参加していない作成者と終わったセッションには出ない',
    { meta: { criteria: ['sessions.participation.withdraw.keeper-entry'] } },
    async () => {
      const user = userEvent.setup();
      const withdrawItem = async (
        viewerId: string,
        sessionPhase: SessionDetail['sessionPhase'],
      ) => {
        await openAs(viewerId, { sessionPhase });
        await user.click(
          screen.getByRole('button', { name: 'セッションの操作' }),
        );
        await screen.findAllByRole('menuitem');
        return screen.queryByRole('menuitem', { name: '辞退する' });
      };
      for (const phase of [
        'RECRUITING',
        'PREPARATION',
        'IN_PROGRESS',
      ] as const) {
        expect(await withdrawItem(gm.userId, phase), phase).toBeVisible();
        expect(await withdrawItem(CREATOR_ID, phase), phase).toBeNull();
      }
      for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
        await openAs(gm.userId, { sessionPhase });
        expect(screen.queryByText('辞退する')).toBeNull();
      }
    },
  );

  it(
    'プレイヤーか観戦者で参加している作成者の操作のメニューに辞退が出て、終わったセッションには出ない',
    { meta: { criteria: ['sessions.participation.withdraw.creator-entry'] } },
    async () => {
      const user = userEvent.setup();
      for (const participantType of ['PLAYER', 'SPECTATOR'] as const) {
        const participants = [
          gm,
          { ...player, userId: CREATOR_ID, participantType },
        ];
        for (const sessionPhase of [
          'RECRUITING',
          'PREPARATION',
          'IN_PROGRESS',
        ] as const) {
          await openAs(CREATOR_ID, { sessionPhase, participants });
          await user.click(
            screen.getByRole('button', { name: 'セッションの操作' }),
          );
          expect(
            await screen.findByRole('menuitem', { name: '辞退する' }),
          ).toBeVisible();
        }
        for (const sessionPhase of ['COMPLETED', 'CANCELLED'] as const) {
          await openAs(CREATOR_ID, { sessionPhase, participants });
          expect(screen.queryByText('辞退する')).toBeNull();
        }
      }
    },
  );

  it(
    '作成者が辞退を開くと、辞退しても管理を続けられることを説明として伝える',
    { meta: { criteria: ['sessions.participation.withdraw.creator-note'] } },
    async () => {
      const user = userEvent.setup();
      const openWithdraw = async (participantType: 'PLAYER' | 'KEEPER') => {
        const self = { ...player, userId: CREATOR_ID, participantType };
        const isKeeper = participantType === 'KEEPER';
        await openAs(CREATOR_ID, {
          participants: isKeeper ? [self] : [gm, self],
          ...(isKeeper
            ? {
                keeperId: CREATOR_ID,
                keeper: { userId: CREATOR_ID, userName: 'creator' },
              }
            : {}),
        });
        await user.click(
          screen.getByRole('button', { name: 'セッションの操作' }),
        );
        await user.click(
          await screen.findByRole('menuitem', { name: '辞退する' }),
        );
        return screen.findByRole('dialog', {
          name: 'セッションから辞退しますか？',
        });
      };
      const asPlayer = await openWithdraw('PLAYER');
      expect(asPlayer).toHaveAccessibleDescription(
        '辞退しても、作成者としてセッションの管理を続けられます。',
      );
      expect(within(asPlayer).getByText('GMだけに通知')).toBeVisible();
      const asKeeper = await openWithdraw('KEEPER');
      expect(asKeeper).toHaveAccessibleDescription(
        /GMがいなくなります。.*作成者としてセッションの管理を続けられます。/,
      );
    },
  );

  it(
    'GM が操作のメニューから辞退を開くと、GM がいなくなることを説明として伝える',
    {
      meta: {
        criteria: [
          'sessions.participation.withdraw.keeper-warning',
          'sessions.participation.a11y.keeper-warning-described',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const openMenu = async () => {
        await user.click(
          screen.getByRole('button', { name: 'セッションの操作' }),
        );
        return screen.findByRole('menuitem', { name: 'セッションを取り消す' });
      };
      await openAs(CREATOR_ID);
      await openMenu();
      expect(screen.queryByRole('menuitem', { name: '辞退する' })).toBeNull();

      await openAs(gm.userId);
      await openMenu();
      await user.click(screen.getByRole('menuitem', { name: '辞退する' }));
      const dialog = await screen.findByRole('dialog', {
        name: 'セッションから辞退しますか？',
      });
      expect(within(dialog).getByText('GMがいなくなります。')).toBeVisible();
      expect(dialog).toHaveAccessibleDescription(/GMがいなくなります/);
      expect(dialog).not.toHaveTextContent('GMに参加辞退の連絡を送ります');
      await user.type(reasonField(dialog), '都合がつかなくなった');
      vi.mocked(withdrawFromSessionAction).mockResolvedValue(ok(undefined));
      await press(user, dialog, '辞退する');
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(withdrawFromSessionAction).toHaveBeenCalledExactlyOnceWith(
        id,
        {
          reason: '都合がつかなくなった',
        },
        false,
      );

      // ほかにも GM がいれば、抜けても GM はいなくならない
      await openAs(gm.userId, {
        participants: [
          gm,
          createMember('2人目のGMの人', { participantType: 'KEEPER' }),
        ],
      });
      await openMenu();
      await user.click(screen.getByRole('menuitem', { name: '辞退する' }));
      expect(
        await screen.findByRole('dialog', {
          name: 'セッションから辞退しますか？',
        }),
      ).not.toHaveTextContent('GMがいなくなります');
    },
  );

  it(
    '理由を書いて辞退すると、ダイアログが閉じて参加者の欄から本人が外れる',
    {
      meta: {
        criteria: [
          'sessions.participation.withdraw.confirm',
          'sessions.participation.a11y.withdraw-focus',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      const detail = await openAs(player.userId);
      vi.mocked(withdrawFromSessionAction).mockImplementation(async () => {
        await detail.refresh({ participants: [gm] });
        return ok(undefined);
      });
      expect(region('参加者').getByText('プレイヤーの人')).toBeVisible();
      const dialog = await openWithdraw(user);
      await waitFor(() => expect(reasonField(dialog)).toHaveFocus());
      await user.type(reasonField(dialog), '都合がつかなくなった');
      expect(withdrawFromSessionAction).not.toHaveBeenCalled();
      await press(user, dialog, '辞退する');

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(withdrawFromSessionAction).toHaveBeenCalledExactlyOnceWith(
        id,
        {
          reason: '都合がつかなくなった',
        },
        false,
      );
      expect(region('参加者').queryByText('プレイヤーの人')).toBeNull();
      expect(region('参加者').getByText('GMの人')).toBeVisible();
    },
  );

  it(
    '理由が空のまま辞退しようとすると、入力を求めて送らない',
    {
      meta: {
        criteria: [
          'sessions.participation.input.withdraw-reason-empty-message',
        ],
      },
    },
    async () => {
      const user = userEvent.setup();
      await openAs(player.userId);
      const dialog = await openWithdraw(user);
      await press(user, dialog, '辞退する');

      expect(
        await within(dialog).findByText('辞退理由を入力してください'),
      ).toBeVisible();
      expect(dialog).toBeVisible();
      expect(withdrawFromSessionAction).not.toHaveBeenCalled();
    },
  );

  it(
    '辞退に失敗すると、理由を残したままダイアログの中にエラーを出す',
    { meta: { criteria: ['sessions.participation.error.withdraw'] } },
    async () => {
      const user = userEvent.setup();
      const save = holdResponse(withdrawFromSessionAction);
      await openAs(player.userId);
      const dialog = await openWithdraw(user);
      await user.type(reasonField(dialog), '都合がつかなくなった');
      await press(user, dialog, '辞退する');
      await save.respond(err({ message: FAILED }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        FAILED,
      );
      expect(dialog).toBeVisible();
      expect(reasonField(dialog)).toHaveValue('都合がつかなくなった');
    },
  );
});

describe('申請管理の入口', () => {
  it(
    '参加者の欄の「申請管理」は、主催者にだけ出る',
    {
      meta: {
        criteria: [
          'sessions.participation.access.applications-link-manager-only',
        ],
      },
    },
    async () => {
      const link = () =>
        region('参加者').queryByRole('link', { name: '申請管理' });
      for (const viewerId of MANAGERS) {
        await openAs(viewerId);
        expect(link()).toHaveAttribute(
          'href',
          expect.stringContaining(`/sessions/${id}/applications`),
        );
      }
      for (const viewerId of NON_MANAGERS) {
        await openAs(viewerId);
        expect(link()).toBeNull();
      }
    },
  );
});
