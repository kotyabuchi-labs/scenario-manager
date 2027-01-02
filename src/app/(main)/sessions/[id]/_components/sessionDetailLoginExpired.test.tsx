import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { mockSession } from '../__mocks__/detailMocks';
import { updateBasicInfoAction, upsertLinkAction } from '../actions';

import { blurDisabledElements } from '@/__tests__/helpers/blurDisabledElements';
import { closeLoginPrompt } from '@/__tests__/helpers/closeLoginPrompt';
import { createForEachCase } from '@/__tests__/helpers/forEachCase';
import { mockVisibleClientRects } from '@/__tests__/helpers/mockVisibleClientRects';
import {
  CREATOR_ID,
  createDetail,
  openSessionDetail,
} from '@/__tests__/helpers/sessionDetail';
import {
  button,
  type DetailForm,
  detailForms,
  field,
  link,
  rewrite,
} from '@/__tests__/helpers/sessionDetailForms';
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

// 1つの test で全部のフォームを順に開いて入力するため、並列実行の負荷で長くかかる。
vi.setConfig({ testTimeout: 60_000 });

const RESTORED = 'ログインの前に入力していた内容を戻しました';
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
/** 入力して送信し、ログインが切れていて失敗したところで、開いた案内を閉じる */
const failByLoginExpired = async ({
  viewerId,
  session,
  action,
  fill,
  confirm,
  submit,
  summary,
}: DetailForm) => {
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
  await closeLoginPrompt(user);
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
    await forEachCase(detailForms, async (form) => {
      const { viewerId, session, action, confirm, submit, expectInput } = form;
      const { user, save } = await failByLoginExpired(form);
      expectInput();
      await waitFor(() => expect(button(submit)).toHaveFocus());
      expect(screen.queryByText('ログインが必要です')).toBeNull();

      await openAs(viewerId, session);
      expect(await screen.findByText(RESTORED)).toBeInTheDocument();
      await waitFor(expectInput);
      save.mockResolvedValueOnce(ok(undefined));
      await confirm?.(user);
      await user.click(button(submit));
      await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
      // リンクの ID（3番目）は、画面を開くたびに新しく決める
      const [first, second] = save.mock.calls.map((args) =>
        action === upsertLinkAction ? args.slice(0, 2) : args,
      );
      expect(second).toEqual(first);
    });
  },
);

it(
  'どのフォームも、同じ画面のままログインし直して送信できたら、次に開いた画面に入力を戻さない',
  { meta: { criteria: ['common.login-expired.discard#session-detail'] } },
  () =>
    forEachCase(detailForms, async (form) => {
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
  vi.mocked(upsertLinkAction).mockResolvedValueOnce(ok(undefined));
  await user.click(within(dialog).getByRole('button', { name: '追加' }));

  await waitFor(() => expect(upsertLinkAction).toHaveBeenCalledTimes(2));
  expect(vi.mocked(upsertLinkAction).mock.calls[1]?.[1]).toEqual({
    linkType: link.linkType,
    url: link.url,
    label: link.label,
  });
});
