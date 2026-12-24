import { composeStories } from '@storybook/react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import * as stories from './ActivityTimeline.stories';

import type { ActivityItem } from '../interface';

const { Default, Empty, LoadError } = composeStories(stories);

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

describe('ActivityTimeline', () => {
  it(
    '取得失敗時はタブと空表示を出さず、再試行を案内する',
    {
      meta: {
        criteria: ['home.error.activity-load'],
        commonEvidence: ['home-activity-failure'],
      },
    },
    () => {
      render(<LoadError />);
      expect(screen.getByRole('status')).toHaveTextContent(
        'アクティビティを取得できませんでした',
      );
      expect(screen.getByRole('button', { name: '再試行' })).toBeVisible();
      expect(screen.queryByRole('tablist')).toBeNull();
      expect(screen.queryByText('最近のアクティビティはありません')).toBeNull();
    },
  );

  it('見出しと、4種類のアクティビティのラベルを表示する', () => {
    render(<Default />);

    const activity = within(
      screen.getByRole('region', { name: '最近のアクティビティ' }),
    );
    const tablist = within(
      activity.getByRole('tablist', { name: 'アクティビティの絞り込み' }),
    );
    const allTab = tablist.getByRole('tab', { name: 'すべて' });
    expect(allTab).toHaveAttribute('aria-selected', 'true');

    const all = within(activity.getByRole('tabpanel', { name: 'すべて' }));
    for (const label of [
      '参加',
      'セッション完了',
      'シナリオ更新',
      'レビュー',
    ]) {
      expect(all.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it('先頭5件に含まれない種類も、タブを切り替えると新着順で最大5件表示する', async () => {
    const user = userEvent.setup();
    const types = [
      'participant_joined',
      'session_completed',
      'scenario_updated',
      'review_created',
    ] as const;
    const activities: ActivityItem[] = types.flatMap((type, groupIndex) =>
      Array.from({ length: 3 }, (_, index) => {
        const itemNumber = groupIndex * 3 + index + 1;
        return {
          id: `activity-${itemNumber}`,
          type,
          description: `アクティビティ${itemNumber}`,
          targetName: '',
          actorName: '',
          timestamp: new Date(Date.UTC(2026, 0, 20 - itemNumber)).toISOString(),
        };
      }),
    );

    render(<Default activities={activities} />);

    const all = within(screen.getByRole('tabpanel', { name: 'すべて' }));
    expect(all.getAllByRole('listitem')).toHaveLength(5);
    expect(all.queryByText('アクティビティ7')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'シナリオ' }));
    const scenario = within(screen.getByRole('tabpanel', { name: 'シナリオ' }));
    const scenarioItems = scenario.getAllByRole('listitem');
    expect(scenarioItems).toHaveLength(5);
    expect(scenarioItems[0]).toHaveTextContent('アクティビティ7');
    expect(scenarioItems[4]).toHaveTextContent('アクティビティ11');
    expect(scenario.queryByText('アクティビティ1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'セッション' }));
    const sessions = within(
      screen.getByRole('tabpanel', { name: 'セッション' }),
    );
    expect(sessions.getAllByRole('listitem')).toHaveLength(5);
    expect(sessions.getByText('アクティビティ1')).toBeVisible();
    expect(sessions.queryByText('アクティビティ7')).not.toBeInTheDocument();
  });

  it('選択したタブに履歴がない場合は、種類に応じた空表示を出す', async () => {
    const user = userEvent.setup();

    render(<Empty />);

    expect(screen.getByText('最近のアクティビティはありません')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'シナリオ' }));
    expect(
      screen.getByText('シナリオのアクティビティはありません'),
    ).toBeVisible();
  });
});
