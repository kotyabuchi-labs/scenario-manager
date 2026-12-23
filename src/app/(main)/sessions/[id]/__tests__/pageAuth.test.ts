import { beforeEach, describe, expect, it, vi } from 'vitest';

import ApplicationsPage from '../applications/page';
import AvailabilityPage from '../schedule/availability/page';
import ScheduleConfirmPage from '../schedule/confirm/page';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { err } from '@/types/result';

const { getCurrentUserId, redirect, downstream } = vi.hoisted(() => ({
  getCurrentUserId: vi.fn(),
  redirect: vi.fn(),
  downstream: {
    isSessionManager: vi.fn(),
    createDbClient: vi.fn(),
    getApplications: vi.fn(),
    getApplicationSessionSummary: vi.fn(),
    getSchedulingPhases: vi.fn(),
    getAvailabilityWorkspaceData: vi.fn(),
    getScheduleRecommendations: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({ redirect, notFound: vi.fn() }));
vi.mock('@/lib/currentUser', () => ({ getCurrentUserId }));
vi.mock('../../participantAdapter', () => ({
  isSessionManager: downstream.isSessionManager,
}));
vi.mock('@/lib/supabase/server', () => ({
  createDbClient: downstream.createDbClient,
}));
vi.mock('../applications/adapter', () => ({
  getApplications: downstream.getApplications,
  getApplicationSessionSummary: downstream.getApplicationSessionSummary,
}));
vi.mock('../scheduleFlowGuards', () => ({
  getSchedulingPhases: downstream.getSchedulingPhases,
}));
vi.mock('../schedule/availability/adapter', () => ({
  getAvailabilityWorkspaceData: downstream.getAvailabilityWorkspaceData,
}));
vi.mock('../schedule/confirm/adapter', () => ({
  getScheduleRecommendations: downstream.getScheduleRecommendations,
}));

vi.mock('@/components/blocks/AuthPrompt', () => ({ LoginRequired: vi.fn() }));
vi.mock('../applications/_components/ApplicationApprovalContent', () => ({
  ApplicationApprovalContent: vi.fn(),
}));
vi.mock(
  '../schedule/availability/_components/SubmitAvailabilityPageContent',
  () => ({
    SubmitAvailabilityPageContent: vi.fn(),
  }),
);
vi.mock(
  '../schedule/availability/_components/ConfirmAvailabilityWorkspace',
  () => ({
    ConfirmAvailabilityWorkspace: vi.fn(),
  }),
);

describe('セッション管理ページの未ログイン時の表示', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUserId.mockResolvedValue(
      err({ reason: 'unauthenticated', message: 'ログインが必要です' }),
    );
  });

  it.each([
    {
      title: '参加申請管理',
      message: '参加申請を管理するにはログインが必要です',
      page: ApplicationsPage,
    },
    {
      title: 'スケジュールの提出',
      message: 'スケジュールを提出するにはログインが必要です',
      page: AvailabilityPage,
    },
    {
      title: '日程確定',
      message: '日程を確定するにはログインが必要です',
      page: ScheduleConfirmPage,
    },
  ])('$titleではデータ取得前にログイン案内を表示する', async ({
    title,
    message,
    page,
  }) => {
    const result = await page({
      params: Promise.resolve({ id: 'session-id' }),
    });

    expect(result).toMatchObject({
      type: LoginRequired,
      props: { title, message },
    });
    expect(redirect).not.toHaveBeenCalled();
    for (const query of Object.values(downstream)) {
      expect(query).not.toHaveBeenCalled();
    }
  });
});
