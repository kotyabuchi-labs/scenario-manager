import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { pageStoryUser } from '../../../../../.storybook/components/PageStoryFrame';
import { mockHomeDate } from './_mocks';
import { HomeDashboard } from './HomeDashboard';

import { createTestQueryClient } from '@/__tests__/helpers/queryClient';
import { AuthProvider } from '@/context';

import type { HomeDashboardData } from '../viewModel';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

/** 取得に成功して、どの区画も0件だったホーム。 */
const emptyHome: HomeDashboardData = {
  userName: 'たろう',
  today: mockHomeDate,
  todayLabel: '3月8日（日）',
  nextSession: null,
  upcoming: { sessions: [], totalCount: 0, hasMore: false },
  todos: [],
  scenarios: [],
  activities: [],
  calendarDates: [],
};

const renderHome = (failed: Partial<HomeDashboardData>) =>
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <AuthProvider initialUser={pageStoryUser}>
        <HomeDashboard {...emptyHome} {...failed} />
      </AuthProvider>
    </QueryClientProvider>,
  );

const sections = [
  {
    key: 'todos',
    region: 'あなたの番',
    subject: '返事や提出が必要な卓',
    loaded: () => screen.queryByText('返事や提出が必要な卓はありません'),
  },
  {
    key: 'upcoming',
    region: '予定されているセッション',
    subject: '日程',
    loaded: () => screen.queryByRole('link', { name: '公開卓を探す' }),
  },
  {
    key: 'scenarios',
    region: '新着おすすめシナリオ',
    subject: '新着おすすめシナリオ',
    loaded: () => screen.queryByText('新着シナリオはまだありません'),
  },
  {
    key: 'activities',
    region: '最近のアクティビティ',
    subject: 'アクティビティ',
    loaded: () => screen.queryByText('最近のアクティビティはありません'),
  },
  {
    key: 'calendarDates',
    region: 'セッションカレンダー',
    subject: '開催日程',
    loaded: () => screen.queryByRole('table', { name: '2026年3月' }),
  },
] as const;

describe('HomeDashboard', () => {
  it('利用者の名前で挨拶する', () => {
    renderHome({});

    expect(
      screen.getByRole('heading', { level: 2, name: 'ようこそ、たろうさん' }),
    ).toBeVisible();
  });

  it(
    '1つの区画だけ取得に失敗しても、その区画だけが失敗と再試行に変わり、ほかの区画は表示する',
    { meta: { commonEvidence: ['home-section-failures'] } },
    () => {
      for (const failed of sections) {
        renderHome({ [failed.key]: null });

        for (const section of sections) {
          if (section === failed) {
            expect(section.loaded()).toBeNull();
          } else {
            expect(section.loaded()).toBeVisible();
          }
        }
        expect(screen.getAllByRole('button', { name: '再試行' })).toEqual([
          within(screen.getByRole('region', { name: failed.region })).getByRole(
            'button',
            { name: '再試行' },
          ),
        ]);
        expect(
          within(screen.getByRole('region', { name: failed.region })).getByRole(
            'status',
          ),
        ).toHaveTextContent(
          `${failed.subject}を取得できませんでした。時間をおいて再度お試しください`,
        );
        cleanup();
      }
    },
  );

  it(
    '予定を取得できなかったときは、次の開催と予定の両方で失敗を伝え、予定が無いときの文を出さない',
    {
      meta: {
        criteria: ['home.error.upcoming-load'],
        commonEvidence: ['home-upcoming-failure'],
      },
    },
    () => {
      renderHome({ upcoming: null, nextSession: 'unavailable' });

      expect(
        screen.getByText('次のセッションの日程を取得できませんでした。'),
      ).toBeVisible();
      expect(
        screen.queryByText('今日も素晴らしい冒険を始めましょう。'),
      ).toBeNull();

      const upcoming = within(
        screen.getByRole('region', { name: '予定されているセッション' }),
      );
      expect(upcoming.getByRole('status')).toHaveTextContent(
        '日程を取得できませんでした',
      );
      expect(upcoming.getByRole('button', { name: '再試行' })).toBeVisible();
      expect(upcoming.queryByText('0件')).toBeNull();
      expect(upcoming.queryByRole('link', { name: '公開卓を探す' })).toBeNull();
    },
  );
});
