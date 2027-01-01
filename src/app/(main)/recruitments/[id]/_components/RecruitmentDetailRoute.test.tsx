import { render, screen } from '@testing-library/react';
import { notFound, redirect } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RecruitmentDetailContent } from './RecruitmentDetailContent';
import { RecruitmentDetailRoute } from './RecruitmentDetailRoute';

import {
  applyToSessionAction,
  cancelApplicationAction,
} from '@/app/(main)/sessions/[id]/actions';
import { SessionNotFoundError } from '@/app/(main)/sessions/[id]/adapter';
import { loadSessionDetailView } from '@/app/(main)/sessions/[id]/viewModel';
import { err, ok } from '@/types/result';

import type { ComponentProps } from 'react';

vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('ページが見つかりません');
  }),
  redirect: vi.fn(() => {
    throw new Error('リダイレクト');
  }),
}));

vi.mock('@/app/(main)/sessions/[id]/viewModel', () => ({
  loadSessionDetailView: vi.fn(),
}));

vi.mock('@/app/(main)/sessions/[id]/actions', () => ({
  applyToSessionAction: vi.fn(),
  cancelApplicationAction: vi.fn(),
}));

vi.mock('./RecruitmentDetailContent', () => ({
  RecruitmentDetailContent: vi.fn(
    ({ session }: ComponentProps<typeof RecruitmentDetailContent>) => (
      <h1>{session.sessionName}</h1>
    ),
  ),
}));

const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const sessionName = 'クトゥルフ神話TRPGの募集';

type DetailData = Extract<
  Awaited<ReturnType<typeof loadSessionDetailView>>,
  { success: true }
>['data'];
type Viewer = Pick<
  DetailData,
  'currentUserId' | 'userRole' | 'participantStatus'
>;

const mockDetail = (viewer: Viewer) => {
  vi.mocked(loadSessionDetailView).mockResolvedValue(
    ok<DetailData>({
      ...viewer,
      session: {
        gameSessionId: id,
        sessionName,
        sessionPhase: 'RECRUITING',
        schedulePhase: 'ADJUSTING',
        scheduleDate: null,
        sessionDescription: '初心者も歓迎です。',
        isBeginnerFriendly: true,
        visibility: 'PUBLIC',
        maxParticipantCount: 4,
        remainingSeatCount: 3,
        tools: null,
        managerIds: ['主催者ID'],
        createdAt: '2026-11-25T00:00:00Z',
        updatedAt: '2026-11-25T00:00:00Z',
        scenario: null,
        scheduleTimeBlocks: [],
        participants: [],
        links: [],
        keeper: null,
        creator: { userId: '主催者ID', userName: '主催者' },
      },
      timeline: [],
      systems: [],
      hasAvailabilitySubmission: false,
      canAssignPlayerSlots: false,
      channelTemplate: undefined,
    }),
  );
};

describe('募集詳細のルート', () => {
  beforeEach(() => vi.clearAllMocks());

  it('募集が見つからない場合は404を表示する', async () => {
    vi.mocked(loadSessionDetailView).mockResolvedValue(
      err(new SessionNotFoundError()),
    );

    await expect(RecruitmentDetailRoute({ id })).rejects.toThrow(
      'ページが見つかりません',
    );
    expect(loadSessionDetailView).toHaveBeenCalledExactlyOnceWith(id);
    expect(notFound).toHaveBeenCalledOnce();
  });

  it('取得時のその他のエラーは呼び出し元に渡す', async () => {
    const error = new Error('募集の詳細を取得できませんでした');
    vi.mocked(loadSessionDetailView).mockResolvedValue(err(error));

    await expect(RecruitmentDetailRoute({ id })).rejects.toBe(error);
    expect(notFound).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: '主催者',
      currentUserId: '主催者ID',
      userRole: 'manager',
      participantStatus: undefined,
    },
    {
      name: '参加確定者',
      currentUserId: '参加者ID',
      userRole: 'participant',
      participantStatus: 'CONFIRMED',
    },
  ] satisfies (Viewer & {
    name: string;
  })[])('$name はセッション詳細に移る', async ({ name: _name, ...viewer }) => {
    mockDetail(viewer);

    await expect(RecruitmentDetailRoute({ id })).rejects.toThrow(
      'リダイレクト',
    );
    expect(redirect).toHaveBeenCalledExactlyOnceWith(`/sessions/${id}`);
  });

  it.each([
    {
      name: '申請中の閲覧者',
      currentUserId: '参加者ID',
      userRole: 'participant',
      participantStatus: 'PENDING',
    },
    {
      name: '却下や取り消しで未申請に戻った閲覧者',
      currentUserId: '参加者ID',
      userRole: 'guest',
      participantStatus: undefined,
    },
    {
      name: '未ログインの閲覧者',
      currentUserId: null,
      userRole: 'guest',
      participantStatus: undefined,
    },
  ] satisfies (Viewer & {
    name: string;
  })[])('$name には募集詳細を描画する', async ({ name: _name, ...viewer }) => {
    mockDetail(viewer);

    render(await RecruitmentDetailRoute({ id }));

    expect(screen.getByRole('heading', { name: sessionName })).toBeVisible();
    expect(redirect).not.toHaveBeenCalled();
    expect(
      vi.mocked(RecruitmentDetailContent).mock.lastCall?.[0],
    ).toMatchObject({
      currentUserId: viewer.currentUserId,
      participantStatus: viewer.participantStatus,
    });
  });

  it('募集詳細に既存の参加申請と取り消し処理を渡す', async () => {
    mockDetail({
      currentUserId: '参加者ID',
      userRole: 'guest',
      participantStatus: undefined,
    });
    render(await RecruitmentDetailRoute({ id }));

    const props = vi.mocked(RecruitmentDetailContent).mock.lastCall?.[0];
    const values = { participantType: 'PLAYER' } as const;
    await props?.onApply(values, false);
    expect(applyToSessionAction).toHaveBeenCalledExactlyOnceWith(
      id,
      values,
      false,
    );
    expect(props?.onCancel).toBe(cancelApplicationAction);
  });
});
