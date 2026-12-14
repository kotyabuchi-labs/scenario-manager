import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionPhaseBadge } from './SessionPhaseBadge';

import { pill } from '@/components/elements/Pill/styles';

describe('SessionPhaseBadge', () => {
  it.each([
    ['RECRUITING', '募集中', 'pink'],
    ['PREPARATION', '準備中', 'blue'],
    ['IN_PROGRESS', '進行中', 'green'],
    ['COMPLETED', '完了', 'green'],
    ['CANCELLED', '中止', 'red'],
  ] as const)('%sの表示名と状態の配色を使う', (phase, label, tone) => {
    render(<SessionPhaseBadge phase={phase} />);

    const badge = screen.getByTestId('badge');
    expect(badge.textContent).toBe(label);
    expect(badge).toHaveClass(pill({ size: 'md', tone }), { exact: true });
  });

  it('未知の状態は元の文字列を中立の配色で表示する', () => {
    render(<SessionPhaseBadge phase="UNKNOWN" />);

    expect(screen.getByText('UNKNOWN')).toBeVisible();
    expect(screen.getByTestId('badge')).toHaveClass(pill({ tone: 'gray' }), {
      exact: true,
    });
  });
});
