import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConfirmWorkspaceStickyBar } from './ConfirmWorkspaceStickyBar';

const timeBlocks = [
  { startAt: '2026-12-12T10:00:00Z', endAt: '2026-12-12T13:30:00Z' },
];

describe('確定の操作バー', () => {
  it.each([
    {
      blocks: [],
      minimum: 180,
      total: '選択中 0分 / 最低 3時間',
      badge: '未選択',
    },
    {
      blocks: timeBlocks,
      minimum: 240,
      total: '選択中 3時間30分 / 最低 4時間',
      badge: '時間不足',
    },
    {
      blocks: timeBlocks,
      minimum: 210,
      total: '選択中 3時間30分 / 最低 3時間30分',
      badge: '最低時間達成',
    },
    {
      blocks: timeBlocks,
      minimum: null,
      total: '選択中 3時間30分',
      badge: '最低時間未設定',
    },
  ])('選択時間と「$badge」バッジを通知する', ({
    blocks,
    minimum,
    total,
    badge,
  }) => {
    render(
      <ConfirmWorkspaceStickyBar
        timeBlocks={blocks}
        minPlaytimeMinutes={minimum}
        primaryActionLabel="日程を確定"
      />,
    );

    const summary = screen.getByText(badge).closest('[aria-live="polite"]');
    expect(summary).toHaveTextContent(total);
  });
});
