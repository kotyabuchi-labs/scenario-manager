import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import { useUpcomingFilters } from '../useUpcomingFilters';
import { SessionsSidePanel } from './SessionsSidePanel';

import type { SessionsSidePanelProps } from './SessionsSidePanel';

const panelProps = {
  counts: { all: 6, scheduled: 3, adjusting: 2, recruiting: 1 },
  nextSession: null,
  month: '2026-11',
  today: '2026-11-01',
  markedDates: ['2026-11-08'],
};

const Subject = (props: Omit<SessionsSidePanelProps, 'upcomingFilters'>) => {
  const upcomingFilters = useUpcomingFilters();
  return <SessionsSidePanel {...props} upcomingFilters={upcomingFilters} />;
};

describe('SessionsSidePanel', () => {
  it('URLのグループを復元し、すべてを選ぶとgroupをURLから除く', async () => {
    const user = userEvent.setup();
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    render(
      <NuqsTestingAdapter
        hasMemory
        searchParams="?group=adjusting"
        onUrlUpdate={onUrlUpdate}
      >
        <Subject {...panelProps} />
      </NuqsTestingAdapter>,
    );

    const groups = screen.getByRole('radiogroup', { name: '表示の切り替え' });
    const all = within(groups).getByRole('radio', { name: /^すべて\s*6件$/ });
    expect(
      within(groups).getByRole('radio', { name: /^参加予定\s*3件$/ }),
    ).toBeInTheDocument();
    const adjusting = within(groups).getByRole('radio', {
      name: /^日程調整\s*2件$/,
    });
    const recruiting = within(groups).getByRole('radio', {
      name: /^募集中\s*1件$/,
    });
    expect(adjusting).toBeChecked();

    await user.click(recruiting);
    await waitFor(() => {
      expect(onUrlUpdate.mock.lastCall?.[0].searchParams.get('group')).toBe(
        'recruiting',
      );
    });
    expect(recruiting).toBeChecked();
    expect(adjusting).not.toBeChecked();

    await user.click(all);
    await waitFor(() => {
      expect(onUrlUpdate.mock.lastCall?.[0].searchParams.has('group')).toBe(
        false,
      );
    });
    expect(all).toBeChecked();
  });

  it('サーバーの今日から次の開催までの日数を出し、卓名から詳細へ移れる', () => {
    const sessionId = '01JDSGRASDHXV365NFJBGZ4CY3';
    const { container } = render(
      <NuqsTestingAdapter hasMemory searchParams="?group=scheduled">
        <Subject
          {...panelProps}
          nextSession={{
            gameSessionId: sessionId,
            sessionName: '夜明けの調査',
            startsAt: '2026-11-07T16:30:00Z',
            today: '2026-11-01',
          }}
        />
      </NuqsTestingAdapter>,
    );

    expect(container).toHaveTextContent(/次の開催まで\s*7\s*日/);
    expect(container).toHaveTextContent(/11月8日（日）.*01:30/);
    const nextLink = screen.getByRole('link', { name: '夜明けの調査' });
    const url = new URL(nextLink.getAttribute('href') ?? '', location.origin);
    expect(url.pathname).toBe(`/sessions/${sessionId}`);
    expect(url.searchParams.get('group')).toBe('scheduled');
  });

  it('シートに履歴へのリンクと次の開催予定がない状態を表示する', () => {
    render(
      <NuqsTestingAdapter>
        <Subject {...panelProps} variant="sheet" />
      </NuqsTestingAdapter>,
    );

    expect(
      screen.getByRole('link', { name: '過去のセッション' }),
    ).toHaveAttribute('href', '/sessions/history');
    expect(
      screen.getByText('予定されているセッションはありません'),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: /^すべて/ })).toBeChecked();
  });

  it.each([
    'adjusting',
    'recruiting',
  ])('group=%s を引き継いで日付から一覧のカレンダー表示へ移れる', async (group) => {
    const user = userEvent.setup();
    const onPreviousMonth = vi.fn();
    const onNextMonth = vi.fn();
    render(
      <NuqsTestingAdapter hasMemory searchParams={`?group=${group}`}>
        <Subject
          {...panelProps}
          onPreviousMonth={onPreviousMonth}
          onNextMonth={onNextMonth}
        />
      </NuqsTestingAdapter>,
    );

    const calendar = within(
      screen.getByRole('region', { name: 'セッションカレンダー' }),
    );
    const dayLink = calendar.getByRole('link', {
      name: '11月8日 セッションあり',
    });
    const url = new URL(dayLink.getAttribute('href') ?? '', location.origin);
    expect(url.pathname).toBe('/sessions');
    expect(url.searchParams.get('view')).toBe('calendar');
    expect(url.searchParams.get('month')).toBe('2026-11');
    expect(url.searchParams.get('day')).toBe('2026-11-08');
    expect(url.searchParams.get('group')).toBe(group);

    await user.click(calendar.getByRole('button', { name: '前の月' }));
    await user.click(calendar.getByRole('button', { name: '次の月' }));
    expect(onPreviousMonth).toHaveBeenCalledOnce();
    expect(onNextMonth).toHaveBeenCalledOnce();
  });
});
