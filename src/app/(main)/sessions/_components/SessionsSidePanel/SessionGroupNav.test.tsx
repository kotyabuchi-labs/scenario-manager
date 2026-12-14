import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionGroupNav } from './SessionGroupNav';

describe('SessionGroupNav', () => {
  it('表示の切り替え先を順に並べ、過去のセッションだけを現在地にする', () => {
    render(<SessionGroupNav />);

    const nav = screen.getByRole('navigation', { name: '表示の切り替え' });
    const links = within(nav).getAllByRole('link');
    const expectedLinks = [
      ['すべて', '/sessions'],
      ['参加予定', '/sessions?group=scheduled'],
      ['日程調整', '/sessions?group=adjusting'],
      ['募集中', '/sessions?group=recruiting'],
      ['過去のセッション', '/sessions/history'],
    ] as const;

    expect(links).toHaveLength(expectedLinks.length);
    for (const [index, [name, href]] of expectedLinks.entries()) {
      const link = within(nav).getByRole('link', { name });
      expect(link).toBe(links[index]);
      expect(link).toHaveAttribute('href', href);
    }
    expect(within(nav).getAllByRole('link', { current: 'page' })).toEqual([
      within(nav).getByRole('link', { name: '過去のセッション' }),
    ]);
  });

  it('件数の数字を表示し、読み上げには単位を付ける', () => {
    render(
      <SessionGroupNav
        counts={{ all: 6, scheduled: 6, adjusting: 0, recruiting: undefined }}
      />,
    );

    const all = screen.getByRole('link', { name: /^すべて\s*6件$/ });
    const adjusting = screen.getByRole('link', { name: /^日程調整\s*0件$/ });
    expect(within(all).getByText('6', { exact: true })).toBeVisible();
    expect(within(adjusting).getByText('0', { exact: true })).toBeVisible();
    expect(screen.getByRole('link', { name: '募集中' })).toBeInTheDocument();
  });
});
