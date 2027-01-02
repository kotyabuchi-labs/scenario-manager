import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import {
  cancelApplicationAction,
  deleteLinkAction,
  requestCharacterSheetsAction,
  updateBasicInfoAction,
  updateSessionPhaseAction,
  upsertLinkAction,
} from '../actions';

import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  applicant,
  CREATOR_ID,
  createDetail,
  gm,
  openSessionDetail,
  player,
} from '@/__tests__/helpers/sessionDetail';
import {
  button,
  type DetailForm,
  type DetailFormName,
  detailForms,
  field,
  link,
  rewrite,
} from '@/__tests__/helpers/sessionDetailForms';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { err, ok } from '@/types/result';

import type { SessionDetail } from '../../interface';

const { useAuth, refresh } = vi.hoisted(() => ({
  useAuth: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => `/sessions/${mockSession.gameSessionId}`,
  useRouter: () => ({ push: vi.fn(), refresh }),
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

// 1つの test で全部の操作を順に行うため、並列実行の負荷で長くかかる。
vi.setConfig({ testTimeout: 60_000 });

const setUp = () => {
  mockVisibleClientRects();
  window.localStorage.clear();
};
const tearDown = () => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
};
beforeEach(setUp);
afterEach(tearDown);
const forEachCase = createForEachCase({ setUp, tearDown });

const openAs = (viewerId: string, overrides: Partial<SessionDetail> = {}) => {
  useAuth.mockReturnValue({
    user: { userId: viewerId },
    isAuthenticated: true,
    isNewUser: false,
  });
  return openSessionDetail({
    viewerId,
    session: createDetail(overrides),
    Wrapper: AuthPromptProvider,
  });
};

type Operation = Pick<
  DetailForm,
  'viewerId' | 'session' | 'action' | 'fill' | 'confirm' | 'submit'
> & {
  form: string;
  /** 結果が分からないときの文に入れる、できたかどうかを確かめたいこと */
  done: string;
  /** 何度送っても結果が同じなので、送り直しであることを伝えない操作 */
  isRepeatable?: boolean;
  /** 結果が分からないときに、残っているはずの入力や表示 */
  expectInput: () => void;
};

const DONE: Record<DetailFormName, string> = {
  基本情報: '基本情報を保存できた',
  GMメモ: 'GMメモを保存できた',
  リンクの追加: 'リンクを保存できた',
  リンクの編集: 'リンクを保存できた',
  'キャラシの URL': 'キャラシを保存できた',
  参加申請: '参加を申請できた',
  辞退: '辞退できた',
  参加者の追加: '参加者を追加できた',
  招待: '招待を送れた',
  参加者を外す: '参加者を外せた',
  日程の再調整: '日程の再調整を始められた',
  セッションの取り消し: 'セッションを取り消せた',
  セッションの完了: 'セッションを完了にできた',
};

const REPEATABLE: DetailFormName[] = [
  'GMメモ',
  'リンクの追加',
  'リンクの編集',
  'キャラシの URL',
];

const operations: Operation[] = [
  ...detailForms.map((form) => ({
    ...form,
    done: DONE[form.form],
    isRepeatable: REPEATABLE.includes(form.form),
  })),
  {
    form: '募集の締め切り',
    viewerId: CREATOR_ID,
    session: { sessionPhase: 'RECRUITING' },
    action: updateSessionPhaseAction,
    fill: async (user) => {
      await user.click(button('募集を締め切る'));
      await screen.findByRole('alertdialog');
    },
    submit: '締め切る',
    done: '募集を締め切れた',
    expectInput: () => expect(screen.getByRole('alertdialog')).toBeVisible(),
  },
  {
    form: 'リンクの削除',
    viewerId: CREATOR_ID,
    session: { links: [link] },
    action: deleteLinkAction,
    fill: async (user) => {
      await user.click(button('本番の部屋を削除'));
      await screen.findByRole('alertdialog');
    },
    submit: '削除する',
    done: 'リンクを削除できた',
    isRepeatable: true,
    expectInput: () => expect(screen.getByRole('alertdialog')).toBeVisible(),
  },
  {
    form: '参加申請の取り消し',
    viewerId: applicant.userId,
    session: { sessionPhase: 'RECRUITING' },
    action: cancelApplicationAction,
    fill: async (user) => {
      await user.click(button('申請取り消し'));
      await screen.findByRole('alertdialog');
    },
    submit: '申請を取り消す',
    done: '参加申請を取り消せた',
    expectInput: () => expect(screen.getByRole('alertdialog')).toBeVisible(),
  },
];

const send = async ({ fill, confirm, submit }: Operation) => {
  const user = userEvent.setup();
  await fill(user);
  await confirm?.(user);
  await user.click(button(submit));
};

it(
  '応答が途切れても、送り直しで成功の応答が届けば、失敗を知らせない',
  {
    meta: {
      criteria: [
        'sessions.detail.error.answer-lost',
        'sessions.participation.error.answer-lost',
        'sessions.schedule.error.answer-lost',
        'sessions.invite.answer-lost',
      ],
    },
  },
  async () => {
    await forEachCase(operations, async (operation) => {
      const { viewerId, session, action } = operation;
      await openAs(viewerId, session);
      const save = vi.mocked(action);
      save
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(ok(undefined));
      await send(operation);

      await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
      // 同じものを送り直す。二重に済むと困る操作は、送り直しであることも伝える
      const [first = [], second = []]: unknown[][] = save.mock.calls;
      expect(second).toEqual(
        operation.isRepeatable ? first : [...first.slice(0, -1), true],
      );
      await waitFor(() => {
        // 完了のダイアログは、送ると完了の知らせに変わって残る
        for (const dialog of [
          ...screen.queryAllByRole('dialog'),
          ...screen.queryAllByRole('alertdialog'),
        ])
          expect(
            within(dialog).queryByRole('button', { name: operation.submit }),
          ).toBeNull();
        expect(screen.queryByRole('button', { name: '保存' })).toBeNull();
      });
      expect(screen.queryByText(/ませんでした/)).toBeNull();
    });
  },
);

it(
  '送り直しても応答を受け取れないと、結果を確認できなかったことを伝え、もう一度送れる',
  {
    meta: {
      criteria: [
        'sessions.detail.error.no-answer',
        'sessions.participation.error.no-answer',
        'sessions.schedule.error.no-answer',
        'sessions.invite.no-answer',
      ],
    },
  },
  async () => {
    await forEachCase(operations, async (operation) => {
      const { viewerId, session, action, done, submit, expectInput } =
        operation;
      await openAs(viewerId, session);
      vi.mocked(action).mockRejectedValue(new TypeError('Failed to fetch'));
      await send(operation);

      // 送信中は入力欄を隠す画面があるので、戻って見えるようになるまで待つ
      await waitFor(() =>
        expect(
          screen.getByText(
            `サーバーに接続できず、${done}か確認できませんでした`,
          ),
        ).toBeVisible(),
      );
      // 送信中の表示が戻るのは、知らせが出たあとになる
      await waitFor(() =>
        expect(button(submit)).not.toHaveAttribute('aria-disabled', 'true'),
      );
      expectInput();
      expect(document.body).not.toHaveTextContent('Failed to fetch');
    });
  },
);

it(
  '結果が分からないまま同じリンクをもう一度送ると同じ ID で送り、変えて送ると新しい ID になる',
  { meta: { criteria: ['sessions.detail.links.resend-single'] } },
  async () => {
    const user = userEvent.setup();
    await openAs(CREATOR_ID);
    const save = vi.mocked(upsertLinkAction);
    save.mockRejectedValue(new TypeError('Failed to fetch'));
    await user.click(button('リンクを追加'));
    await screen.findByRole('dialog', { name: 'リンクを追加' });
    await rewrite(user, /URL/, 'https://example.com/new');
    const sendAgain = async (count: number) => {
      await waitFor(() =>
        expect(button('追加')).not.toHaveAttribute('aria-disabled', 'true'),
      );
      await user.click(button('追加'));
      await waitFor(() => expect(save).toHaveBeenCalledTimes(count));
      await screen.findByRole('alert');
    };
    await sendAgain(3);
    await sendAgain(6);
    await rewrite(user, /ラベル/, '控室');
    await sendAgain(9);

    const ids = save.mock.calls.map(([, , newLinkId]) => newLinkId);
    expect(new Set(ids.slice(0, 6)).size).toBe(1);
    expect(new Set(ids.slice(6)).size).toBe(1);
    expect(ids[6]).not.toBe(ids[0]);
  },
);

it('ID がほかのリンクと重なったら、新しい ID で1回やり直し、何も知らせない', async () => {
  const user = userEvent.setup();
  await openAs(CREATOR_ID);
  const save = vi.mocked(upsertLinkAction);
  save
    .mockResolvedValueOnce(
      err({ message: 'リンクを保存できませんでした', isIdTaken: true }),
    )
    .mockResolvedValueOnce(ok(undefined));
  await user.click(button('リンクを追加'));
  const dialog = await screen.findByRole('dialog', { name: 'リンクを追加' });
  await rewrite(user, /URL/, 'https://example.com/new');
  await user.click(button('追加'));

  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(screen.queryByText(/保存できませんでした/)).toBeNull();
  const [first, second] = save.mock.calls.map(([, , newLinkId]) => newLinkId);
  expect(save).toHaveBeenCalledTimes(2);
  expect(second).not.toBe(first);
});

it(
  'キャラシの登録を促す操作も、応答が途切れると裏で送り直し、それでも届かなければ、確認できなかったことを伝える',
  {
    meta: {
      criteria: [
        'sessions.detail.error.answer-lost',
        'sessions.detail.error.no-answer',
      ],
    },
  },
  async () => {
    const user = userEvent.setup();
    const lost = new TypeError('Failed to fetch');
    const request = vi.mocked(requestCharacterSheetsAction);
    request
      .mockRejectedValueOnce(lost)
      .mockResolvedValueOnce(ok({ status: 'SENT' }));
    await openAs(CREATOR_ID, {
      participants: [{ ...player, hasCharacterSheet: false }, gm],
    });
    await user.click(button('キャラシの登録を促す'));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(request.mock.calls.map(([, isResend]) => isResend)).toEqual([
      false,
      true,
    ]);
    await waitFor(() =>
      expect(button('キャラシの登録を促す')).not.toHaveAttribute('aria-busy'),
    );
    expect(screen.queryByText(/ませんでした/)).toBeNull();

    request.mockRejectedValue(lost);
    await user.click(button('キャラシの登録を促す'));
    expect(
      await screen.findByText(
        'サーバーに接続できず、キャラシの登録を促せたか確認できませんでした',
      ),
    ).toBeVisible();
  },
);

it(
  'ほかの人が先に編集していると、入力を残したまま知らせ、確認のあとに最新の内容を読み込める',
  {
    meta: {
      criteria: [
        'sessions.detail.error.info-conflict',
        'sessions.detail.error.info-conflict-reload',
      ],
    },
  },
  async () => {
    const user = userEvent.setup();
    const message =
      'ほかの人が先に編集したため、基本情報を保存できませんでした';
    vi.mocked(updateBasicInfoAction).mockResolvedValue(err({ message }));
    await openAs(CREATOR_ID);
    await user.click(button('基本情報を編集'));
    await rewrite(user, /セッション名/, '雪の館');
    await user.click(screen.getByRole('radio', { name: 'フォロワーのみ' }));
    await user.click(button('保存'));

    await waitFor(() => expect(screen.getByText(message)).toBeVisible());
    expect(field(/セッション名/)).toHaveValue('雪の館');
    expect(screen.getByRole('radio', { name: 'フォロワーのみ' })).toBeChecked();
    expect(screen.queryByRole('button', { name: '保存' })).toBeNull();

    const openReload = async () => {
      await user.click(button('最新の内容を読み込む'));
      return within(
        await screen.findByRole('alertdialog', {
          name: '変更を保存せずに読み込みますか？',
        }),
      );
    };
    const cancelled = await openReload();
    await user.click(cancelled.getByRole('button', { name: 'キャンセル' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(field(/セッション名/)).toHaveValue('雪の館');
    expect(refresh).not.toHaveBeenCalled();

    const confirmed = await openReload();
    await user.click(confirmed.getByRole('button', { name: '読み込む' }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    await waitFor(() => expect(button('基本情報を編集')).toHaveFocus());
    expect(screen.queryByRole('textbox', { name: /セッション名/ })).toBeNull();
  },
);
