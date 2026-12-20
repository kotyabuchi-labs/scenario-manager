import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { NotificationBell } from './NotificationBell';

import {
  createQueryTestWrapper,
  createTestQueryClient,
} from '@/__tests__/helpers/queryClient';
import { notificationKeys } from '@/app/(main)/notifications/notificationQueries';

import type { NotificationSummary } from '@/app/(main)/notifications/interface';

vi.mock('next/navigation', () => ({ usePathname: () => '/scenarios' }));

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
