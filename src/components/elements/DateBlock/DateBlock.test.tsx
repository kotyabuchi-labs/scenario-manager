import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DateBlock } from './DateBlock';

describe('DateBlock', () => {
  it.each([
    'large',
    'small',
  ] as const)('%s で月・日・曜日の順に表示し、読み上げ用の開催日を持つ', (size) => {
    render(<DateBlock date="2026-12-06" size={size} />);

    const time = screen.getByText('12月6日（日）').closest('time');
    expect(time).toHaveAttribute('datetime', '2026-12-06');
    expect(time).toHaveClass(`dateBlock__root--size_${size}`);
    expect(
      Array.from(
        time?.querySelectorAll('[aria-hidden="true"]') ?? [],
        (element) => element.textContent,
      ),
    ).toEqual(['12月', '6', '日']);
  });

  it('年月で区切った一覧では月を読み上げ用の日付に含め、日と曜日を表示する', () => {
    render(<DateBlock date="2026-12-06" size="monthGrouped" />);

    const time = screen.getByText('12月6日（日）').closest('time');
    expect(time).toHaveClass('dateBlock__root--size_monthGrouped');
    expect(screen.queryByText('12月')).not.toBeInTheDocument();
    expect(screen.getByText('6')).toBeVisible();
    expect(screen.getByText('日')).toBeVisible();
  });

  it('大きい未定ブロックには未定と日程調整の両方を表示する', () => {
    render(<DateBlock date={null} />);

    expect(screen.getByText('未定')).toBeVisible();
    expect(screen.getByText('日程調整')).toBeVisible();
    expect(screen.getByText('日程未定').parentElement).toHaveClass(
      'dateBlock__root--tone_pending',
    );
  });

  it('小さい未定ブロックには未定を表示する', () => {
    render(<DateBlock size="small" />);

    expect(screen.getByText('未定')).toBeVisible();
    expect(screen.queryByText('日程調整')).not.toBeInTheDocument();
  });

  it('選択中の未定ブロックには点線とアクセント色を組み合わせる', () => {
    render(<DateBlock size="small" isHighlighted />);

    expect(screen.getByText('未定').parentElement).toHaveClass(
      'dateBlock__root--tone_pendingAccent',
    );
  });

  it('強調時はアクセント色のバリアントを使い、補足を読み上げられる', () => {
    render(
      <DateBlock date="2026-12-06" isHighlighted accessiblePrefix="次の開催" />,
    );

    expect(screen.getByText('次の開催').closest('time')).toHaveClass(
      'dateBlock__root--tone_accent',
    );
  });
});
