import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationBell } from './NotificationBell';
import { NotificationBellLink } from './NotificationBellLink';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { notificationExamples } from '@/app/(main)/notifications/__mocks__/notificationMocks';
import { markAllNotificationsReadAction } from '@/app/(main)/notifications/actions';
import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { err, ok } from '@/types/result';

import type { NotificationSummary } from '@/app/(main)/notifications/interface';

vi.mock('next/navigation', () => ({ usePathname: () => '/scenarios' }));
vi.mock('@/app/(main)/notifications/actions', () => ({
  markAllNotificationsReadAction: vi.fn(),
  markNotificationReadAction: vi.fn(),
}));

const renderWithUnread = (unreadCount: number) => {
  const queryClient = createTestQueryClient();
  const summary: NotificationSummary = { unreadCount, latest: [] };
  queryClient.setQueryData(notificationKeys.summary, summary);
  render(<NotificationBell />, {
    wrapper: createQueryTestWrapper({ queryClient }),
  });
};

describe('ヘッダーの通知のボタン', () => {
  it(
    '未読が3件あると「3」のバッジを出し、アクセシブル名は「通知（未読 3件）」になる',
    {
      meta: {
        criteria: [
          'notifications.a11y.bell-name',
          'notifications.bell.badge-count',
        ],
      },
    },
    () => {
      renderWithUnread(3);
      const bell = screen.getByRole('button', { name: '通知（未読 3件）' });
      expect(within(bell).getByText('3')).toBeInTheDocument();
    },
  );

  it(
    '未読が0件だとバッジを出さず、アクセシブル名は「通知」になる',
    {
      meta: {
        criteria: [
          'notifications.a11y.bell-name',
          'notifications.bell.no-badge-when-zero',
        ],
      },
    },
    () => {
      renderWithUnread(0);
      const bell = screen.getByRole('button', { name: '通知' });
      expect(bell.querySelector('[data-part="badge"]')).toBeNull();
    },
  );

  it(
    '未読が120件だと「99+」のバッジを出す',
    { meta: { criteria: ['notifications.bell.badge-cap'] } },
    () => {
      renderWithUnread(120);
      const bell = screen.getByRole('button', { name: '通知（未読 120件）' });
      expect(within(bell).getByText('99+')).toBeInTheDocument();
    },
  );

  it('通知が1件も無いとき、パネルに「新しい通知はありません」を出し、一覧を出さない', async () => {
    const user = userEvent.setup();
    renderWithUnread(0);
    await user.click(screen.getByRole('button', { name: '通知' }));
    const panel = await screen.findByRole('dialog', { name: '最近の通知' });
    expect(
      within(panel).getByText('新しい通知はありません'),
    ).toBeInTheDocument();
    expect(within(panel).queryByRole('list')).toBeNull();
  });
});

describe('通知を確認できないとき', () => {
  const fetchSummary = vi.fn<typeof fetch>();
  const failed = async () => new Response('{}', { status: 503 });
  const THREE_UNREAD: NotificationSummary = {
    unreadCount: 3,
    latest: [notificationExamples.applicationReceived],
  };

  /** PC のボタンとスマホのリンクを両方出す。 */
  const renderBells = () => {
    const queryClient = createTestQueryClient();
    const show = () =>
      render(
        <>
          <NotificationBell />
          <NotificationBellLink />
          <SystemMessage />
        </>,
        { wrapper: createQueryTestWrapper({ queryClient }) },
      );
    return { queryClient, show };
  };
  const REFRESH_FAILED = '通知（未読 3件、最新の通知を確認できませんでした）';
  const marks = () => document.querySelectorAll('[data-part="failure"]');
  /** 前に3件を取得したあとの取り直しに失敗した状態で描く。 */
  const failRefresh = async () => {
    fetchSummary.mockImplementationOnce(failed);
    const { queryClient, show } = renderBells();
    queryClient.setQueryData(notificationKeys.summary, THREE_UNREAD);
    show();
    await act(() =>
      queryClient.refetchQueries({ queryKey: notificationKeys.summary }),
    );
  };
  const openPanel = async (name: string) => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name }));
    return {
      user,
      panel: await screen.findByRole('dialog', { name: '最近の通知' }),
    };
  };

  beforeEach(() => {
    fetchSummary.mockReset();
    vi.spyOn(globalThis, 'fetch').mockImplementation(fetchSummary);
  });
  afterEach(() => {
    vi.mocked(globalThis.fetch).mockRestore();
  });

  it(
    '最初の取得に失敗すると、未読0件とせず、ベルとパネルで確認できなかったことを知らせる',
    { meta: { criteria: ['notifications.error.bell-initial-load'] } },
    async () => {
      fetchSummary.mockImplementation(failed);
      renderBells().show();

      const { panel } = await openPanel('通知（確認できませんでした）');

      expect(
        screen.getByRole('link', { name: '通知（確認できませんでした）' }),
      ).toBeInTheDocument();
      expect(
        within(panel).getByText('通知を確認できませんでした'),
      ).toBeInTheDocument();
      expect(within(panel).queryByText(/未読/)).toBeNull();
      expect(within(panel).queryByText('新しい通知はありません')).toBeNull();
    },
  );

  it(
    '取り直しに失敗すると、前の件数と通知を残し、最新の通知を確認できなかったことを知らせる',
    { meta: { criteria: ['notifications.error.bell-refresh'] } },
    async () => {
      await failRefresh();

      const { panel } = await openPanel(REFRESH_FAILED);

      expect(
        screen.getByRole('link', { name: REFRESH_FAILED }),
      ).toBeInTheDocument();
      expect(
        within(panel).getByText('最新の通知を確認できませんでした'),
      ).toBeInTheDocument();
      expect(within(panel).getByText('未読 3件')).toBeInTheDocument();
      expect(within(panel).getAllByRole('listitem')).toHaveLength(1);
    },
  );

  it(
    '最初の取得でも取り直しでも、失敗するとPCとスマホのベルに確認できていない印を付ける',
    { meta: { criteria: ['notifications.error.bell-mark'] } },
    async () => {
      const expectMarks = async (name: string) => {
        const button = await screen.findByRole('button', { name });
        const link = screen.getByRole('link', { name });
        expect(button.querySelector('[data-part="failure"]')).not.toBeNull();
        expect(link.querySelector('[data-part="failure"]')).not.toBeNull();
      };

      fetchSummary.mockImplementationOnce(failed);
      renderBells().show();
      await expectMarks('通知（確認できませんでした）');
      cleanup();

      await failRefresh();
      await expectMarks(REFRESH_FAILED);
    },
  );

  const failInitialLoadAndOpen = async () => {
    fetchSummary.mockImplementationOnce(failed);
    renderBells().show();
    return openPanel('通知（確認できませんでした）');
  };

  it(
    '最初の取得でも取り直しでも、「再試行」を押して取得できると、件数と通知を出し、確認できなかったことの表示を消す',
    { meta: { criteria: ['notifications.error.bell-retry'] } },
    async () => {
      const expectRecovered = async ({
        user,
        panel,
      }: Awaited<ReturnType<typeof openPanel>>) => {
        fetchSummary.mockResolvedValueOnce(
          Response.json({ ...THREE_UNREAD, unreadCount: 4 }),
        );

        await user.click(within(panel).getByRole('button', { name: '再試行' }));

        expect(await within(panel).findByText('未読 4件')).toBeInTheDocument();
        expect(within(panel).getAllByRole('listitem')).toHaveLength(1);
        expect(within(panel).queryByText(/確認できませんでした/)).toBeNull();
        expect(marks()).toHaveLength(0);
        // 押したボタンが消えるので、パネルの見出しへフォーカスを移す
        await waitFor(() =>
          expect(within(panel).getByText(/^通知/)).toHaveFocus(),
        );
      };

      await expectRecovered(await failInitialLoadAndOpen());
      cleanup();

      await failRefresh();
      await expectRecovered(await openPanel(REFRESH_FAILED));
    },
  );

  it('再試行の結果を待つ間にほかへ移ったフォーカスは、取得できても動かさない', async () => {
    const { user, panel } = await failInitialLoadAndOpen();
    const pending = Promise.withResolvers<Response>();
    fetchSummary.mockReturnValueOnce(pending.promise);
    await user.click(within(panel).getByRole('button', { name: '再試行' }));

    await user.tab();
    const showAll = within(panel).getByRole('link', {
      name: 'すべての通知を見る',
    });
    expect(showAll).toHaveFocus();
    await act(async () => pending.resolve(Response.json(THREE_UNREAD)));

    expect(await within(panel).findByText('未読 3件')).toBeInTheDocument();
    expect(showAll).toHaveFocus();
  });

  it('再試行がもう一度失敗したことも、読み上げで分かるように文を入れ替えて知らせる', async () => {
    const { user, panel } = await failInitialLoadAndOpen();
    const notice = within(panel).getByRole('alert');
    expect(notice).toHaveTextContent(/^通知を確認できませんでした$/);
    const pending = Promise.withResolvers<Response>();
    fetchSummary.mockReturnValueOnce(pending.promise);

    await user.click(within(panel).getByRole('button', { name: '再試行' }));
    await waitFor(() =>
      expect(notice).toHaveTextContent(/^通知を確認しています$/),
    );

    await act(async () => pending.resolve(await failed()));
    await waitFor(() =>
      expect(notice).toHaveTextContent(/^通知を確認できませんでした$/),
    );
  });

  it(
    '取り直しに失敗したまま既読の保存も失敗すると、理由を知らせ、確認できていない印を残す',
    { meta: { criteria: ['notifications.read.error-unconfirmed'] } },
    async () => {
      await failRefresh();
      fetchSummary.mockImplementation(failed);
      vi.mocked(markAllNotificationsReadAction).mockResolvedValueOnce(
        err({ reason: 'unavailable', message: '理由の文言' }),
      );
      const { user, panel } = await openPanel(REFRESH_FAILED);

      await user.click(
        within(panel).getByRole('button', { name: 'すべて既読にする' }),
      );

      expect(
        await screen.findByText('通知を既読にできませんでした。理由の文言'),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole('button', { name: REFRESH_FAILED }),
      ).toBeInTheDocument();
    },
  );

  it(
    '既読の保存の応答が途切れたら送り直し、済んでいれば既読の表示のままで、応答が無いままなら未読に戻して知らせる',
    {
      meta: {
        criteria: [
          'notifications.read.answer-lost#bell',
          'notifications.read.no-answer#bell',
        ],
      },
    },
    async () => {
      const unconfirmed =
        'サーバーに接続できず、通知を既読にできたか確認できませんでした';
      fetchSummary.mockResolvedValueOnce(Response.json(THREE_UNREAD));
      renderBells().show();
      const { user, panel } = await openPanel('通知（未読 3件）');
      const readAll = () =>
        user.click(
          within(panel).getByRole('button', { name: 'すべて既読にする' }),
        );
      const save = vi.mocked(markAllNotificationsReadAction).mockReset();

      fetchSummary.mockImplementation(async () => Response.json(THREE_UNREAD));
      save.mockRejectedValue(new Error('Failed to fetch'));
      await readAll();
      expect(await screen.findByText(unconfirmed)).toBeInTheDocument();
      expect(await within(panel).findByText('未読 3件')).toBeInTheDocument();

      fetchSummary.mockImplementation(async () =>
        Response.json({ unreadCount: 0, latest: [] }),
      );
      save
        .mockReset()
        .mockRejectedValueOnce(new Error('Failed to fetch'))
        .mockResolvedValue(ok(undefined));
      await readAll();
      await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(screen.queryByText(unconfirmed)).not.toBeInTheDocument(),
      );
      expect(
        await screen.findByRole('button', { name: '通知' }),
      ).toBeInTheDocument();
    },
  );

  it(
    '再試行の結果を待つ間は「再取得中...」と出し、通知が無いとは表示せず、ボタンをもう一度押せない',
    { meta: { criteria: ['common.notice.retry-label#notification-bell'] } },
    async () => {
      const { user, panel } = await failInitialLoadAndOpen();
      const pending = Promise.withResolvers<Response>();
      fetchSummary.mockReturnValueOnce(pending.promise);

      await user.click(within(panel).getByRole('button', { name: '再試行' }));

      const retry = await within(panel).findByRole('button', {
        name: /再取得中\.\.\.$/,
      });
      expect(retry).toHaveTextContent('再取得中...');
      expect(retry).toHaveAttribute('aria-disabled', 'true');
      expect(retry).toHaveFocus();
      expect(within(panel).queryByText('新しい通知はありません')).toBeNull();
      await user.click(retry);
      expect(fetchSummary).toHaveBeenCalledTimes(2);

      await act(async () => pending.resolve(await failed()));
      expect(
        await within(panel).findByText('通知を確認できませんでした'),
      ).toBeInTheDocument();
      expect(retry).toHaveFocus();
      expect(retry).toHaveAccessibleName('再試行');
    },
  );
});
