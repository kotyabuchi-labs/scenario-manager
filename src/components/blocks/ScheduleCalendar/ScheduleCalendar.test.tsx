import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScheduleCalendar } from './ScheduleCalendar';

const selectedDate = new Date('2026-12-06T00:00+09:00');

describe('スケジュールカレンダー', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-05T12:00+09:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('日付ボタンに段階、読み上げ用の説明、時間帯と補足を表示する', () => {
    render(
      <ScheduleCalendar
        selectedDates={[selectedDate]}
        onSelect={vi.fn()}
        disabled={[]}
        days={{
          '2026-12-06': {
            level: 0,
            lines: ['19:00〜21:00', '22:00〜23:30'],
            caption: '他2人が参加可能',
            label: '自分のスケジュール2件、他2人が参加可能',
          },
          '2026-12-07': { level: 1, label: '必須参加者4人中1人が参加可能' },
          '2026-12-08': { level: 2, label: '必須参加者4人中2人が参加可能' },
          '2026-12-09': { level: 3, label: '必須参加者4人中4人が参加可能' },
        }}
      />,
    );

    const selected = screen.getByRole('button', {
      name: '12月6日 自分のスケジュール2件、他2人が参加可能',
    });
    expect(selected).toHaveAttribute('data-level', '0');
    expect(selected).not.toHaveAttribute('aria-pressed');
    expect(screen.getByRole('gridcell', { selected: true })).toContainElement(
      selected,
    );
    expect(within(selected).getByText('19:00〜21:00')).toBeVisible();
    expect(within(selected).getByText('22:00〜23:30')).toBeVisible();
    expect(within(selected).getByText('他2人が参加可能')).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: '12月7日 必須参加者4人中1人が参加可能',
      }),
    ).toHaveAttribute('data-level', '1');
    expect(
      screen.getByRole('button', {
        name: '12月8日 必須参加者4人中2人が参加可能',
      }),
    ).toHaveAttribute('data-level', '2');
    expect(
      screen.getByRole('button', {
        name: '12月9日 必須参加者4人中4人が参加可能',
      }),
    ).toHaveAttribute('data-level', '3');
  });

  it('今日のボタンの読み上げ用ラベルに「今日」を含める', () => {
    render(
      <ScheduleCalendar
        selectedDates={[selectedDate]}
        onSelect={vi.fn()}
        days={{
          '2026-12-05': { level: 1, label: '他1人が参加可能' },
        }}
      />,
    );

    expect(
      screen.getByRole('button', { name: '12月5日（今日） 他1人が参加可能' }),
    ).toBeInTheDocument();
  });

  it('矢印キーで日付のフォーカスを移動し、Enterで選択できる', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <ScheduleCalendar
        selectedDates={[selectedDate]}
        onSelect={onSelect}
        multiple={false}
        disabled={[]}
        days={{
          '2026-12-06': { level: 2, label: '必須参加者4人中2人が参加可能' },
          '2026-12-07': { level: 3, label: '必須参加者4人中4人が参加可能' },
        }}
      />,
    );

    screen
      .getByRole('button', { name: '12月6日 必須参加者4人中2人が参加可能' })
      .focus();
    const nextDay = screen.getByRole('button', {
      name: '12月7日 必須参加者4人中4人が参加可能',
    });

    await user.keyboard('{ArrowRight}');
    expect(nextDay).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith([new Date('2026-12-07T00:00+09:00')]);
  });
});
