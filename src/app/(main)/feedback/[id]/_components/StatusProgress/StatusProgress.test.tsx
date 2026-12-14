import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StatusProgress } from './StatusProgress';

describe('StatusProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T00:00:00Z'));
  });

  afterEach(() => vi.useRealTimers());

  it('現在の段階を文字でも示し、日付と未到達の段階を表示する', () => {
    render(
      <StatusProgress
        progress={{
          kind: 'steps',
          steps: [
            {
              status: 'NEW',
              state: 'reached',
              changedAt: '2025-11-18T00:00:00Z',
            },
            { status: 'TRIAGED', state: 'reached', changedAt: null },
            {
              status: 'PLANNED',
              state: 'current',
              changedAt: '2026-11-17T15:30:00Z',
            },
            { status: 'IN_PROGRESS', state: 'upcoming', changedAt: null },
            { status: 'DONE', state: 'upcoming', changedAt: null },
          ],
        }}
      />,
    );

    const region = screen.getByRole('region', { name: '対応の状況' });
    const steps = within(region).getAllByRole('listitem');
    const currentStep = within(region).getByRole('listitem', {
      current: 'step',
    });

    expect(steps).toHaveLength(5);
    expect(steps[0]).toHaveTextContent('2025年11月18日');
    expect(steps[1]).toHaveTextContent('到達済み');
    expect(steps[2]).toBe(currentStep);
    expect(currentStep).toHaveTextContent('対応予定');
    expect(currentStep).toHaveTextContent('現在');
    expect(currentStep).not.toHaveTextContent('2026年');
    expect(within(currentStep).getByText('11月18日')).toHaveAttribute(
      'datetime',
      '2026-11-17T15:30:00Z',
    );
    expect(steps[3]).toHaveTextContent('まだ');
    expect(steps[4]).toHaveTextContent('まだ');
  });

  it('対応しない場合はその状態と日付を表示する', () => {
    render(
      <StatusProgress
        progress={{
          kind: 'closed',
          status: 'WONT_FIX',
          changedAt: '2026-11-18T00:00:00Z',
          mergedIntoId: null,
        }}
      />,
    );

    expect(screen.getByText('対応しない')).toBeVisible();
    expect(screen.getByText('11月18日')).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('重複の場合は統合先へのリンクで一覧の検索条件を引き継ぐ', () => {
    render(
      <StatusProgress
        listQuery="?category=BUG"
        progress={{
          kind: 'closed',
          status: 'DUPLICATE',
          changedAt: null,
          mergedIntoId: '01JFEEDBACK0001',
        }}
      />,
    );

    expect(screen.getByText('重複')).toBeVisible();
    expect(screen.getByRole('link', { name: '統合先を見る' })).toHaveAttribute(
      'href',
      '/feedback/01JFEEDBACK0001?category=BUG',
    );
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('統合先が分からない重複にはリンクを出さない', () => {
    render(
      <StatusProgress
        progress={{
          kind: 'closed',
          status: 'DUPLICATE',
          changedAt: null,
          mergedIntoId: null,
        }}
      />,
    );

    expect(screen.getByText('重複')).toBeVisible();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
