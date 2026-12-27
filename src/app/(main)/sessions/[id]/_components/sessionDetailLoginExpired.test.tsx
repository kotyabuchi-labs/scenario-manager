import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { searchUsersAction } from '../../memberSearch/actions';
import { mockSession } from '../__mocks__/detailMocks';
import {
  addParticipantAction,
  applyToSessionAction,
  cancelSessionAction,
  completeSessionAction,
  removeParticipantAction,
  rescheduleSessionAction,
  updateBasicInfoAction,
  updateCharacterSheetAction,
  updateMemoAction,
  upsertLinkAction,
  withdrawFromSessionAction,
} from '../actions';
import {
  getInviteCandidatesAction,
  inviteToSessionAction,
} from '../invite/actions';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  CREATOR_ID,
  createDetail,
  openSessionDetail,
  player,
  region,
} from '@/__tests__/helpers/sessionDetail';
import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { err, ok } from '@/types/result';

import type { SessionDetail } from '../../interface';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock('@/context', () => ({ useAuth }));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));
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
vi.mock('../../adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../adapter')>()),
  getAllSystems: vi.fn(),
}));
vi.mock('../schedule/availability/adapter', () => ({
  hasUserAvailabilitySubmission: vi.fn(),
}));
vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));

// 1つの test で全部のフォームを順に開いて入力するため、並列実行の負荷で長くかかる。
vi.setConfig({ testTimeout: 60_000 });

type User = ReturnType<typeof userEvent.setup>;

const RESTORED = 'ログインの前に入力していた内容を戻しました';
const OUTSIDER_ID = 'id-無関係の人';
const link = {
  linkId: 'link-a',
  sessionId: mockSession.gameSessionId,
  linkType: 'CCFOLIA',
  url: 'https://ccfolia.com/rooms/a',
  label: '本番の部屋',
  createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-01T10:00:00Z',
} as const;
/** 開始時刻を過ぎた日程 */
const startedBlock = {
  gameScheduleTimeBlockId: '01JNPAYED00000000000000001',
  sessionId: mockSession.gameSessionId,
  startAt: '2026-03-07T11:00:00Z',
  endAt: '2026-03-07T14:00:00Z',
  blockOrder: 1,
  createdBy: CREATOR_ID,
  createdAt: '2026-03-01T00:00:00Z',
  updatedAt: '2026-03-01T00:00:00Z',
};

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
const button = (name: string) => screen.getByRole('button', { name });
const field = (name: string | RegExp) => screen.getByRole('textbox', { name });
const rewrite = async (user: User, name: string | RegExp, text: string) => {
  await user.clear(field(name));
  await user.type(field(name), text);
};

type Form = {
  form: string;
  viewerId: string;
  session?: Partial<SessionDetail>;
  action: (...args: never[]) => Promise<unknown>;
  /** フォームを開いて入力する */
  fill: (user: User) => Promise<void>;
  /** 送信の前に毎回する確認 */
  confirm?: (user: User) => Promise<void>;
  submit: string;
  /** 案内に添える、できなかったこと */
  summary: string;
  expectInput: () => void;
};

const forms: Form[] = [
  {
    form: '基本情報',
    viewerId: CREATOR_ID,
    action: updateBasicInfoAction,
    fill: async (user) => {
      await user.click(button('基本情報を編集'));
      await rewrite(user, /セッション名/, '雪の館');
      await user.click(screen.getByRole('radio', { name: 'フォロワーのみ' }));
      await user.click(button('シナリオを解除'));
    },
    submit: '保存',
    summary: '基本情報を保存できませんでした',
    expectInput: () => {
      expect(field(/セッション名/)).toHaveValue('雪の館');
      expect(
        screen.getByRole('radio', { name: 'フォロワーのみ' }),
      ).toBeChecked();
      expect(region('基本情報').getByText('シナリオ未設定')).toBeVisible();
    },
  },
  {
    form: 'GMメモ',
    viewerId: CREATOR_ID,
    action: updateMemoAction,
    fill: async (user) => {
      await user.click(button('GMメモを編集'));
      await rewrite(user, 'GMメモ', '犯人は執事');
    },
    submit: '保存',
    summary: 'GMメモを保存できませんでした',
    expectInput: () => expect(field('GMメモ')).toHaveValue('犯人は執事'),
  },
  {
    form: 'リンクの追加',
    viewerId: CREATOR_ID,
    session: { links: [link] },
    action: upsertLinkAction,
    fill: async (user) => {
      await user.click(button('リンクを追加'));
      await screen.findByRole('dialog', { name: 'リンクを追加' });
      await rewrite(user, /URL/, 'https://example.com/new');
      await rewrite(user, /ラベル/, '控室');
    },
    submit: '追加',
    summary: 'リンクを保存できませんでした',
    expectInput: () => {
      expect(field(/URL/)).toHaveValue('https://example.com/new');
      expect(field(/ラベル/)).toHaveValue('控室');
    },
  },
  {
    form: 'リンクの編集',
    viewerId: CREATOR_ID,
    session: { links: [link] },
    action: upsertLinkAction,
    fill: async (user) => {
      await user.click(button('本番の部屋を編集'));
      await screen.findByRole('dialog', { name: 'リンクを編集' });
      await rewrite(user, /ラベル/, '前半の部屋');
    },
    submit: '更新',
    summary: 'リンクを保存できませんでした',
    expectInput: () => {
      expect(field(/URL/)).toHaveValue(link.url);
      expect(field(/ラベル/)).toHaveValue('前半の部屋');
    },
  },
  {
    form: 'キャラシの URL',
    viewerId: player.userId,
    action: updateCharacterSheetAction,
    fill: async (user) => {
      await user.click(button('キャラクターシートURLを編集'));
      await rewrite(
        user,
        'キャラクターシートURL',
        'https://example.com/sheet/new',
      );
    },
    submit: '保存',
    summary: 'キャラシを保存できませんでした',
    expectInput: () =>
      expect(field('キャラクターシートURL')).toHaveValue(
        'https://example.com/sheet/new',
      ),
  },
  {
    form: '参加申請',
    viewerId: OUTSIDER_ID,
    session: { sessionPhase: 'RECRUITING' },
    action: applyToSessionAction,
    fill: async (user) => {
      await user.click(button('参加申請'));
      await screen.findByRole('dialog', { name: 'セッションに参加申請' });
      await user.click(screen.getByRole('radio', { name: /^観戦/ }));
      await user.type(field('一言メッセージ'), 'よろしくお願いします');
    },
    submit: '申請を送る',
    summary: '参加を申請できませんでした',
    expectInput: () => {
      expect(screen.getByRole('radio', { name: /^観戦/ })).toBeChecked();
      expect(field('一言メッセージ')).toHaveValue('よろしくお願いします');
    },
  },
  {
    form: '辞退',
    viewerId: player.userId,
    action: withdrawFromSessionAction,
    fill: async (user) => {
      await user.click(button('辞退する'));
      await screen.findByRole('dialog', {
        name: 'セッションから辞退しますか？',
      });
      await user.type(field('辞退の理由'), '体調が悪いため');
    },
    submit: '辞退する',
    summary: '辞退できませんでした',
    expectInput: () =>
      expect(field('辞退の理由')).toHaveValue('体調が悪いため'),
  },
  {
    form: '参加者の追加',
    viewerId: CREATOR_ID,
    action: addParticipantAction,
    fill: async (user) => {
      await user.click(button('参加者を追加'));
      await screen.findByRole('dialog', { name: '参加者を追加' });
      vi.mocked(searchUsersAction).mockResolvedValue(
        ok([
          {
            user_id: '01HNEWC0MER000000000000001',
            user_name: 'daiyaku',
            nickname: '代役の人',
            image: null,
          },
        ]),
      );
      await user.type(field('利用者を探す'), '代役');
      await user.click(await screen.findByRole('radio', { name: /代役の人/ }));
      await user.click(screen.getByRole('radio', { name: '観戦者' }));
    },
    submit: '追加する',
    summary: '参加者を追加できませんでした',
    expectInput: () => {
      expect(screen.getByRole('radio', { name: /代役の人/ })).toBeChecked();
      expect(screen.getByRole('radio', { name: '観戦者' })).toBeChecked();
    },
  },
  {
    form: '招待',
    viewerId: CREATOR_ID,
    session: { visibility: 'LINK_ONLY' },
    action: inviteToSessionAction,
    fill: async (user) => {
      vi.mocked(getInviteCandidatesAction).mockResolvedValue(
        ok({
          following: [
            {
              user_id: '01HNEWC0MER000000000000001',
              user_name: 'daiyaku',
              nickname: '代役の人',
              image: null,
            },
          ],
          invitedUserIds: [],
        }),
      );
      await user.click(button('招待を送る'));
      await user.click(
        await screen.findByRole('checkbox', { name: /代役の人/ }),
      );
    },
    submit: '1人に送る',
    summary: '招待を送れませんでした',
    expectInput: () => {
      expect(screen.getByRole('checkbox', { name: /代役の人/ })).toBeChecked();
      expect(button('1人に送る')).toBeVisible();
    },
  },
  {
    form: '参加者を外す',
    viewerId: CREATOR_ID,
    action: removeParticipantAction,
    fill: async (user) => {
      await user.click(button('プレイヤーの人の操作'));
      await user.click(
        await screen.findByRole('menuitem', { name: '参加者から外す' }),
      );
      await screen.findByRole('dialog', {
        name: 'プレイヤーの人さんを参加者から外す',
      });
      await user.type(
        field('プレイヤーの人さんへのメッセージ'),
        '連絡が取れなかったため',
      );
    },
    submit: '外す',
    summary: '参加者を外せませんでした',
    expectInput: () =>
      expect(field('プレイヤーの人さんへのメッセージ')).toHaveValue(
        '連絡が取れなかったため',
      ),
  },
  {
    form: '日程の再調整',
    viewerId: CREATOR_ID,
    session: {
      sessionPhase: 'IN_PROGRESS',
      schedulePhase: 'CONFIRMED',
      scheduleTimeBlocks: [startedBlock],
    },
    action: rescheduleSessionAction,
    fill: async (user) => {
      await user.click(button('セッションの操作'));
      await user.click(
        await screen.findByRole('menuitem', { name: '日程を再調整する' }),
      );
      await screen.findByRole('dialog', { name: '日程の再調整' });
      await user.click(screen.getByRole('checkbox', { name: /^3月7日/ }));
      await user.type(field('参加者へのメッセージ'), '人数が揃わなかったため');
    },
    submit: '再調整を始める',
    summary: '日程の再調整を始められませんでした',
    expectInput: () => {
      expect(screen.getByRole('checkbox', { name: /^3月7日/ })).toBeChecked();
      expect(field('参加者へのメッセージ')).toHaveValue(
        '人数が揃わなかったため',
      );
    },
  },
  {
    form: 'セッションの取り消し',
    viewerId: CREATOR_ID,
    session: { sessionPhase: 'RECRUITING' },
    action: cancelSessionAction,
    fill: async (user) => {
      await user.click(button('セッションの操作'));
      await user.click(
        await screen.findByRole('menuitem', { name: 'セッションを取り消す' }),
      );
      await screen.findByRole('alertdialog');
      await user.type(field(/取り消し理由/), '急用のため');
    },
    confirm: async (user) => {
      await user.type(field(/「取り消す」と入力/), '取り消す');
    },
    submit: 'セッションを取り消す',
    summary: 'セッションを取り消せませんでした',
    expectInput: () => expect(field(/取り消し理由/)).toHaveValue('急用のため'),
  },
  {
    form: 'セッションの完了',
    viewerId: CREATOR_ID,
    session: { sessionPhase: 'IN_PROGRESS' },
    action: completeSessionAction,
    fill: async (user) => {
      await user.click(button('セッションを完了にする'));
      await screen.findByRole('dialog', {
        name: 'セッションを完了にしますか？',
      });
      await user.type(field(/GMメモ/), '次は続編');
    },
    submit: '完了する',
    summary: 'セッションを完了にできませんでした',
    expectInput: () => expect(field(/GMメモ/)).toHaveValue('次は続編'),
  },
];

/** 入力して送信し、ログインが切れていて失敗したところで、開いた案内を閉じる */
const failByLoginExpired = async ({
  viewerId,
  session,
  action,
  fill,
  confirm,
  submit,
  summary,
}: Form) => {
  const save = vi.mocked(action);
  save.mockResolvedValueOnce(
    err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
  );
  const user = userEvent.setup();
  await openAs(viewerId, session);
  await fill(user);
  await confirm?.(user);
  await user.click(button(submit));

  const prompt = await screen.findByText(
    `ログインが切れたため、${summary}。入力した内容は残っています。ログインしてから、もう一度お試しください。`,
  );
  expect(prompt).toBeVisible();
  await user.click(button('あとで'));
  await waitFor(() => expect(prompt).not.toBeInTheDocument());
  return { user, save };
};

it(
  'どのフォームも、ログインが切れていたら案内を開いて入力を残し、ログインし直すと戻って送信できる',
  {
    meta: {
      criteria: [
        'common.login-expired.prompt#session-detail',
        'common.login-expired.restore#session-detail',
        'common.login-expired.focus#session-detail',
      ],
    },
  },
  async () => {
    blurDisabledElements();
    await forEachCase(forms, async (form) => {
      const { viewerId, session, confirm, submit, expectInput } = form;
      const { user, save } = await failByLoginExpired(form);
      expectInput();
      // リンクのフォームの戻り先は、不足として残している（common.login-expired.focus#session-link）
      if (form.action !== upsertLinkAction)
        await waitFor(() => expect(button(submit)).toHaveFocus());
      expect(screen.queryByText('ログインが必要です')).toBeNull();

      await openAs(viewerId, session);
      expect(await screen.findByText(RESTORED)).toBeInTheDocument();
      await waitFor(expectInput);
      save.mockResolvedValueOnce(ok(undefined));
      await confirm?.(user);
      await user.click(button(submit));
      await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
      const [first, second] = save.mock.calls;
      expect(second).toEqual(first);
    });
  },
);

it(
  'どのフォームも、同じ画面のままログインし直して送信できたら、次に開いた画面に入力を戻さない',
  { meta: { criteria: ['common.login-expired.discard#session-detail'] } },
  () =>
    forEachCase(forms, async (form) => {
      const { user, save } = await failByLoginExpired(form);
      expect(window.localStorage.length).toBeGreaterThan(0);

      save.mockResolvedValueOnce(ok(undefined));
      await user.click(button(form.submit));
      await waitFor(() => expect(window.localStorage).toHaveLength(0));
      expect(save).toHaveBeenCalledTimes(2);

      await openAs(form.viewerId, form.session);
      expect(screen.queryByText(RESTORED)).toBeNull();
    }),
);

it(
  'その間に基本情報が変わっていたら、入力を戻すときに確かめるよう伝える',
  { meta: { criteria: ['common.login-expired.changed-note'] } },
  async () => {
    vi.mocked(updateBasicInfoAction).mockResolvedValueOnce(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
    const user = userEvent.setup();
    await openAs(CREATOR_ID);
    await user.click(button('基本情報を編集'));
    await rewrite(user, /セッション名/, '雪の館');
    await user.click(button('保存'));
    await screen.findByRole('dialog');

    await openAs(CREATOR_ID, { updatedAt: '2026-03-01T00:00:00Z' });

    expect(
      await screen.findByText(
        `${RESTORED}。基本情報はその間に変わっています。確かめてから保存してください`,
      ),
    ).toBeInTheDocument();
    expect(field(/セッション名/)).toHaveValue('雪の館');
  },
);

it('編集していたリンクが、その間に削除されていたら、入力を追加として戻す', async () => {
  vi.mocked(upsertLinkAction).mockResolvedValueOnce(
    err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
  );
  const user = userEvent.setup();
  await openAs(CREATOR_ID, { links: [link] });
  await user.click(button('本番の部屋を編集'));
  await screen.findByRole('dialog', { name: 'リンクを編集' });
  await user.click(button('更新'));
  await screen.findByText(/^ログインが切れたため/);

  await openAs(CREATOR_ID, { links: [] });
  const dialog = await screen.findByRole('dialog', { name: 'リンクを追加' });
  expect(within(dialog).getByRole('textbox', { name: /URL/ })).toHaveValue(
    link.url,
  );
  vi.mocked(upsertLinkAction).mockResolvedValueOnce(ok(link));
  await user.click(within(dialog).getByRole('button', { name: '追加' }));

  await waitFor(() => expect(upsertLinkAction).toHaveBeenCalledTimes(2));
  expect(vi.mocked(upsertLinkAction).mock.calls[1]?.[1]).toEqual({
    linkType: link.linkType,
    url: link.url,
    label: link.label,
  });
});
