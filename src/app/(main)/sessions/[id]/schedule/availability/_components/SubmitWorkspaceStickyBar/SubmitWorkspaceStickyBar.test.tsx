import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SubmitWorkspaceStickyBar } from './SubmitWorkspaceStickyBar';

const timeBlocks = [
  { startAt: '2026-12-12T10:00:00Z', endAt: '2026-12-12T13:30:00Z' },
];

describe('提出の操作バー', () => {
  it('合計時間と件数を通知し、提出状態を表示する', () => {
    const { rerender } = render(
      <SubmitWorkspaceStickyBar
        timeBlocks={timeBlocks}
        primaryActionLabel="提出を保存"
        statusText="未保存の変更があります"
      />,
    );

    expect(screen.getByText('合計 3時間30分 / 1件')).toHaveAttribute(
      'aria-live',
      'polite',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      '未保存の変更があります',
    );

    rerender(
      <SubmitWorkspaceStickyBar
        timeBlocks={[]}
        primaryActionLabel="提出を保存"
        statusText="未提出"
      />,
    );
    expect(screen.getByText('合計 0分 / 0件')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('未提出');
  });
});
