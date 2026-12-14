import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { MiniCalendar } from './MiniCalendar';

describe('MiniCalendar', () => {
  it('表示月に含まれる今日とセッションの日程を読み上げ用テキストで伝える', () => {
    render(
      <MiniCalendar
        month="2027-01"
        today="2027-01-31"
        markedDates={['2027-01-15']}
      />,
    );

    const day = screen.getByRole('cell', { name: /1月15日 セッションあり/ });
    expect(day).not.toHaveAttribute('title');
    expect(screen.getByText('1月31日（今日）').closest('time')).toHaveAttribute(
      'aria-current',
      'date',
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('表示される月と月送りの操作を親から受け取る', async () => {
    const user = userEvent.setup();
    const onPreviousMonth = vi.fn();
    const onNextMonth = vi.fn();
    render(
      <MiniCalendar
        month="2027-02"
        today="2027-01-31"
        markedDates={[]}
        onPreviousMonth={onPreviousMonth}
        onNextMonth={onNextMonth}
      />,
    );

    await user.click(screen.getByRole('button', { name: '前の月' }));
    await user.click(screen.getByRole('button', { name: '次の月' }));
    expect(onPreviousMonth).toHaveBeenCalledOnce();
    expect(onNextMonth).toHaveBeenCalledOnce();
    expect(screen.getByRole('table', { name: '2027年2月' })).toBeVisible();
  });

  it('日付に渡された遷移先をリンクにする', () => {
    render(
      <MiniCalendar
        month="2027-01"
        today="2027-01-31"
        markedDates={['2027-01-15']}
        getDateHref={(date) => ({
          pathname: '/sessions',
          query: { view: 'calendar', day: date },
        })}
      />,
    );

    expect(
      screen.getByRole('link', { name: '1月15日 セッションあり' }),
    ).toHaveAttribute('href', '/sessions?view=calendar&day=2027-01-15');
  });
});
