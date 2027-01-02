import { cleanup, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import RecruitmentsErrorPage from '../recruitments/error';
import { SessionsBrowseRoute } from './(browse)/SessionsBrowseRoute';
import {
  completedSession,
  preparationSession,
} from './[id]/__mocks__/detailMocks';
import { SessionDetailRoute } from './[id]/_components/SessionDetailRoute';
import ApplicationsPage from './[id]/applications/page';
import AvailabilityPage from './[id]/schedule/availability/page';
import ScheduleConfirmPage from './[id]/schedule/confirm/page';
import SessionsErrorPage from './error';
import SessionHistoryDetailPage from './history/[id]/page';
import { SessionHistoryRoute } from './history/SessionHistoryRoute';

import { renderRoute } from '@/__tests__/helpers/renderRoute';
import { RecruitmentDetailRoute } from '@/app/(main)/recruitments/[id]/_components/RecruitmentDetailRoute';
import { SessionVisibilities } from '@/db/enum';
import { ok } from '@/types/result';

import type * as AuthPrompt from '@/components/blocks/AuthPrompt';
import type * as ScenariosAdapter from '../scenarios/adapter';
import type * as SessionDetailAdapter from './[id]/adapter';

const { getSessionDetail } = vi.hoisted(() => ({ getSessionDetail: vi.fn() }));
vi.mock(
  '@/lib/currentUser',
  () => import('@/__tests__/helpers/unavailableViewer'),
);
vi.mock('../scenarios/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof ScenariosAdapter>()),
  getAllSystems: async () => ok([]),
}));
vi.mock('./[id]/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof SessionDetailAdapter>()),
  getSessionDetail,
}));
vi.mock('@/app/(main)/scenarios/[id]/adapter', () => ({
  getScenarioReviewStats: async () => ok({ reviewCount: 0, avgRating: null }),
}));
vi.mock('./[id]/actions', () => ({
  applyToSessionAction: vi.fn(),
  cancelApplicationAction: vi.fn(),
}));

// 利用者を確認できないまま描いたときの表示。中身は確かめたいことに関わらない
vi.mock('./_components/LoginPrompt', () => ({
  LoginPrompt: ({ message }: { message: string }) => <p>{message}</p>,
}));
vi.mock('@/components/blocks/AuthPrompt', async (importOriginal) => ({
  ...(await importOriginal<typeof AuthPrompt>()),
  LoginRequired: ({ message }: { message: string }) => <p>{message}</p>,
}));
vi.mock('./[id]/_components/SessionDetailContent', () => ({
  SessionDetailContent: () => <p>詳細の中身</p>,
}));
vi.mock('./history/[id]/_components/EndedSessionDetailContent', () => ({
  EndedSessionDetailContent: () => <p>詳細の中身</p>,
}));
vi.mock('../recruitments/[id]/_components/RecruitmentDetailContent', () => ({
  RecruitmentDetailContent: () => <p>詳細の中身</p>,
}));

const expectLoadError = (
  name?: string,
  message = 'セッションを取得できませんでした',
) => {
  expect(screen.queryByText(/ログインが必要|詳細の中身/), name).toBeNull();
  expect(screen.getByText(message), name).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: '再試行' }),
    name,
  ).toBeInTheDocument();
};

const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

describe('利用者を確認できないときのセッションの画面', () => {
  beforeEach(() => vi.resetAllMocks());

  it(
    'セッション一覧は、ログインの案内の代わりに、取得できなかったことと再試行を出す',
    { meta: { criteria: ['sessions.list.error.viewer-check-failed'] } },
    async () => {
      await renderRoute(SessionsBrowseRoute, SessionsErrorPage);

      expectLoadError();
    },
  );

  it(
    '過去のセッションの一覧は、ログインの案内の代わりに、取得できなかったことと再試行を出す',
    { meta: { criteria: ['sessions.access.history-viewer-check-failed'] } },
    async () => {
      await renderRoute(SessionHistoryRoute, SessionsErrorPage);

      expectLoadError();
    },
  );

  it(
    '詳細は、見つからない画面や未ログインの人向けの表示の代わりに、取得できなかったことと再試行を出す',
    { meta: { criteria: ['sessions.access.viewer-check-failed'] } },
    async () => {
      const routes = [
        {
          name: 'セッションの詳細',
          session: preparationSession,
          load: () => SessionDetailRoute({ id }),
          ErrorPage: SessionsErrorPage,
          message: 'セッションを取得できませんでした',
        },
        {
          name: '募集の詳細',
          session: preparationSession,
          load: () => RecruitmentDetailRoute({ id }),
          ErrorPage: RecruitmentsErrorPage,
          message: '募集を取得できませんでした',
        },
        {
          name: '履歴の詳細',
          session: completedSession,
          load: () =>
            SessionHistoryDetailPage({ params: Promise.resolve({ id }) }),
          ErrorPage: SessionsErrorPage,
          message: 'セッションを取得できませんでした',
        },
      ];
      // 公開なら未ログインの人向けの表示に、フォロワー限定なら見つからない画面になりうる
      const { PUBLIC, FOLLOWERS_ONLY } = SessionVisibilities;
      for (const { value: visibility, label } of [PUBLIC, FOLLOWERS_ONLY]) {
        for (const { name, session, load, ErrorPage, message } of routes) {
          getSessionDetail.mockResolvedValue(ok({ ...session, visibility }));
          await renderRoute(load, ErrorPage);

          expectLoadError(`${name}（${label}）`, message);
          cleanup();
        }
      }
    },
  );

  it(
    '参加申請の管理は、ログインの案内の代わりに、取得できなかったことと再試行を出す',
    {
      meta: { criteria: ['sessions.participation.error.viewer-check-failed'] },
    },
    async () => {
      await renderRoute(
        () => ApplicationsPage({ params: Promise.resolve({ id }) }),
        SessionsErrorPage,
      );

      expectLoadError();
    },
  );

  it(
    'スケジュールの提出と日程の確定は、ログインの案内の代わりに、取得できなかったことと再試行を出す',
    { meta: { criteria: ['sessions.schedule.error.viewer-check-failed'] } },
    async () => {
      for (const Page of [AvailabilityPage, ScheduleConfirmPage]) {
        await renderRoute(
          () => Page({ params: Promise.resolve({ id }) }),
          SessionsErrorPage,
        );

        expectLoadError(Page.name);
        cleanup();
      }
    },
  );
});
