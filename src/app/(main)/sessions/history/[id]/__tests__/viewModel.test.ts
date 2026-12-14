import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cancelledSession,
  completedSession,
  inProgressSession,
  mockCreator,
  mockKeeper,
} from '../../../[id]/__mocks__/detailMocks';
import { getSessionDetail, SessionNotFoundError } from '../../../[id]/adapter';
import { getCurrentUserId } from '../../../adapter';
import { loadEndedSessionView } from '../viewModel';

import { getScenarioReviewStats } from '@/app/(main)/scenarios/[id]/adapter';
import { err, ok } from '@/types/result';

import type { SessionDetail } from '../../../interface';

vi.mock('../../../adapter', () => ({
  getCurrentUserId: vi.fn(),
}));
vi.mock('../../../[id]/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../[id]/adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('@/app/(main)/scenarios/[id]/adapter', () => ({
  getScenarioReviewStats: vi.fn(),
}));

const id = completedSession.gameSessionId;
const reviewStats = { reviewCount: 4, avgRating: 4.25 };

describe('過去のセッションの詳細', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCurrentUserId).mockResolvedValue(mockCreator.userId);
    vi.mocked(getSessionDetail).mockResolvedValue(ok(completedSession));
    vi.mocked(getScenarioReviewStats).mockResolvedValue(ok(reviewStats));
  });

  it('進行中なら通常の詳細へのリダイレクトを返す', async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(ok(inProgressSession));

    await expect(loadEndedSessionView(id)).resolves.toEqual(
      ok({ kind: 'redirect' }),
    );
    expect(getScenarioReviewStats).not.toHaveBeenCalled();
  });

  it.each([
    completedSession,
    cancelledSession,
  ])('$sessionPhase の詳細を返す', async (session) => {
    vi.mocked(getSessionDetail).mockResolvedValue(ok(session));

    await expect(loadEndedSessionView(id)).resolves.toMatchObject(
      ok({
        kind: 'view',
        view: {
          sessionPhase: session.sessionPhase,
          completedAt: session.completedAt,
          currentUserId: mockCreator.userId,
          viewerRole: 'host',
          scenario: { scenarioId: session.scenarioId, ...reviewStats },
        },
      }),
    );
    expect(getScenarioReviewStats).toHaveBeenCalledWith(session.scenarioId);
  });

  it('確定した参加者だけを返し、GMの表示名と画像を参加者の行から取得する', async () => {
    const gmImage = '/storybook/avatar-haruka.jpg';
    const participants = completedSession.participants.map((participant) =>
      participant.userId === mockKeeper.userId
        ? {
            ...participant,
            user: {
              ...participant.user,
              nickname: 'しおり',
              image: gmImage,
            },
          }
        : participant,
    );
    vi.mocked(getSessionDetail).mockResolvedValue(
      ok({ ...completedSession, participants }),
    );

    const result = await loadEndedSessionView(id);

    expect(result).toMatchObject(
      ok({
        kind: 'view',
        view: {
          gm: {
            userId: mockKeeper.userId,
            displayName: 'しおり',
            image: gmImage,
          },
          participants: [
            {
              userId: mockKeeper.userId,
              nickname: 'しおり',
              image: gmImage,
              participantType: 'KEEPER',
            },
            {
              nickname: 'プレイヤーA',
              participantType: 'PLAYER',
            },
          ],
        },
      }),
    );
  });

  it.each([
    { keeper: mockKeeper, gm: mockKeeper },
    { keeper: null, gm: mockCreator },
  ])('参加者の行がないGMは $gm.userName と表示する', async ({ keeper, gm }) => {
    vi.mocked(getSessionDetail).mockResolvedValue(
      ok({
        ...completedSession,
        keeper,
        keeperId: keeper?.userId ?? null,
        participants: [],
      }),
    );

    await expect(loadEndedSessionView(id)).resolves.toMatchObject(
      ok({
        kind: 'view',
        view: {
          gm: { userId: gm.userId, displayName: gm.userName, image: null },
        },
      }),
    );
  });

  it('確定日程から日本時間の開催日とプレイ時間の合計を返す', async () => {
    const block = {
      sessionId: id,
      createdBy: mockCreator.userId,
      createdAt: completedSession.createdAt,
      updatedAt: completedSession.updatedAt,
    };
    const scheduleTimeBlocks: SessionDetail['scheduleTimeBlocks'] = [
      {
        ...block,
        gameScheduleTimeBlockId: 'first',
        blockOrder: 1,
        startAt: '2026-11-21T16:00:00Z',
        endAt: '2026-11-21T18:30:00Z',
      },
      {
        ...block,
        gameScheduleTimeBlockId: 'second',
        blockOrder: 2,
        startAt: '2026-11-22T07:00:00Z',
        endAt: '2026-11-22T09:00:00Z',
      },
    ];
    vi.mocked(getSessionDetail).mockResolvedValue(
      ok({ ...completedSession, scheduleTimeBlocks }),
    );

    await expect(loadEndedSessionView(id)).resolves.toMatchObject(
      ok({
        kind: 'view',
        view: { schedule: { date: '2026-11-22', durationMinutes: 270 } },
      }),
    );
  });

  it('無関係な閲覧者にはフォロワー限定のセッションを見つからないとして返す', async () => {
    vi.mocked(getCurrentUserId).mockResolvedValue('stranger');
    vi.mocked(getSessionDetail).mockResolvedValue(
      ok({ ...completedSession, visibility: 'FOLLOWERS_ONLY' }),
    );

    await expect(loadEndedSessionView(id)).resolves.toEqual(
      err(expect.any(SessionNotFoundError)),
    );
    expect(getScenarioReviewStats).not.toHaveBeenCalled();
  });

  it('未ログインでも公開の詳細を閲覧できる', async () => {
    vi.mocked(getCurrentUserId).mockResolvedValue(null);

    await expect(loadEndedSessionView(id)).resolves.toMatchObject(
      ok({
        kind: 'view',
        view: { currentUserId: null, viewerRole: null },
      }),
    );
    expect(getSessionDetail).toHaveBeenCalledWith(id, false);
  });

  it('セッションが見つからない場合は取得元のエラーを返す', async () => {
    const error = new SessionNotFoundError();
    vi.mocked(getSessionDetail).mockResolvedValue(err(error));

    await expect(loadEndedSessionView(id)).resolves.toEqual(err(error));
    expect(getScenarioReviewStats).not.toHaveBeenCalled();
  });

  it('シナリオのレビュー集計に失敗した場合は取得元のエラーを返す', async () => {
    const error = new Error('レビューの取得に失敗しました');
    vi.mocked(getScenarioReviewStats).mockResolvedValue(err(error));

    await expect(loadEndedSessionView(id)).resolves.toEqual(err(error));
  });
});
