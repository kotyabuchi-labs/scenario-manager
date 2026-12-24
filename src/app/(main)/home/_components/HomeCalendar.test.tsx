import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { HomeCalendar } from './HomeCalendar';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

describe('HomeCalendar', () => {
  it(
    '読み込み失敗時は予定のない暦と区別して再試行を案内する',
    {
      meta: {
        criteria: ['home.error.calendar-load'],
        commonEvidence: ['home-calendar-failure'],
      },
    },
    () => {
      render(<HomeCalendar today="2027-01-31" markedDates={null} />);
      const calendar = within(
        screen.getByRole('region', { name: 'セッションカレンダー' }),
      );
      expect(calendar.getByRole('status')).toHaveTextContent(
        '開催日程を取得できませんでした',
      );
      expect(calendar.queryByRole('table')).toBeNull();
      expect(calendar.getAllByRole('button')).toEqual([
        calendar.getByRole('button', { name: '再試行' }),
      ]);
    },
  );

  it('年境界をまたいでも前月と翌月で月送りを止め、フォーカスを保持する', async () => {
    const user = userEvent.setup();
    render(<HomeCalendar today="2027-01-31" markedDates={[]} />);
    const previous = screen.getByRole('button', { name: '前の月' });
    const next = screen.getByRole('button', { name: '次の月' });
    expect(screen.getByRole('table', { name: '2027年1月' })).toBeVisible();
    expect(previous).toHaveAttribute('aria-disabled', 'false');
    expect(next).toHaveAttribute('aria-disabled', 'false');

    await user.tab();
    expect(previous).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(previous).toHaveAttribute('aria-disabled', 'true');
    expect(previous).toBeEnabled();
    expect(previous).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.click(previous);
    expect(screen.getByRole('table', { name: '2026年12月' })).toBeVisible();
    await user.tab();
    expect(next).toHaveFocus();
    await user.keyboard(' ');
    await user.keyboard(' ');
    expect(next).toHaveAttribute('aria-disabled', 'true');
    expect(next).toBeEnabled();
    expect(next).toHaveFocus();
    await user.click(next);
    expect(screen.getByRole('table', { name: '2027年2月' })).toBeVisible();
    await user.click(previous);
    expect(screen.getByRole('table', { name: '2027年1月' })).toBeVisible();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
