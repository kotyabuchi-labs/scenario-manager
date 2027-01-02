import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cancelledSession,
  completedSession,
  inProgressSession,
  mockCreator,
  mockKeeper,
} from '../../../[id]/__mocks__/detailMocks';
import { getSessionDetail, SessionNotFoundError } from '../../../[id]/adapter';
import { ownReviewFixture } from '../__mocks__/endedSessionView';
import { getSessionRecap } from '../adapter';
import { loadEndedSessionView } from '../viewModel';

import {
  getOwnReview,
  getScenarioReviewStats,
  getUserScenarioPreference,
} from '@/app/(main)/scenarios/[id]/adapter';
import { getPageViewerId } from '@/lib/pageViewerId';
import { err, ok } from '@/types/result';

import type { SessionDetail } from '../../../interface';

vi.mock('@/lib/pageViewerId', () => ({ getPageViewerId: vi.fn() }));
vi.mock('../../../[id]/adapter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../[id]/adapter')>()),
  getSessionDetail: vi.fn(),
}));
vi.mock('../adapter', () => ({ getSessionRecap: vi.fn() }));
vi.mock('@/app/(main)/scenarios/[id]/adapter', () => ({
  getOwnReview: vi.fn(),
  getScenarioReviewStats: vi.fn(),
  getUserScenarioPreference: vi.fn(),
}));

const id = completedSession.gameSessionId;
const reviewStats = { reviewCount: 4, avgRating: 4.25 };

describe('過去のセッションの詳細', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getPageViewerId).mockResolvedValue(mockCreator.userId);
    vi.mocked(getSessionDetail).mockResolvedValue(ok(completedSession));
    vi.mocked(getScenarioReviewStats).mockResolvedValue(ok(reviewStats));
    vi.mocked(getSessionRecap).mockResolvedValue(ok(null));
    vi.mocked(getOwnReview).mockResolvedValue(ok(null));
    vi.mocked(getUserScenarioPreference).mockResolvedValue(ok(null));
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
              userId: mockKeeper.userId,
              userName: mockKeeper.userName,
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

  it('未ログインでも公開の詳細を閲覧できる', async () => {
    vi.mocked(getPageViewerId).mockResolvedValue(null);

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

  const loadOwn = async () => {
    const result = await loadEndedSessionView(id);
    return result.success && result.data.kind === 'view'
      ? result.data.view.ownReview
      : undefined;
  };

  it('自分のレビューとプレイ済みを返し、読み込めないときは投稿していない状態と区別する', async () => {
    await expect(loadOwn()).resolves.toEqual({ review: null, isPlayed: false });
    expect(getOwnReview).toHaveBeenCalledWith(
      completedSession.scenarioId,
      mockCreator.userId,
    );

    vi.mocked(getOwnReview).mockResolvedValue(ok(ownReviewFixture));
    vi.mocked(getUserScenarioPreference).mockResolvedValue(
      err(new Error('失敗')),
    );
    await expect(loadOwn()).resolves.toEqual({
      review: ownReviewFixture,
      isPlayed: null,
    });

    vi.mocked(getOwnReview).mockResolvedValue(err(new Error('失敗')));
    await expect(loadOwn()).resolves.toBe('unavailable');
  });

  it(
    'レビューの節は、完了してシナリオのあるセッションに関わった人にだけ出す',
    { meta: { criteria: ['sessions.history.detail.review-audience'] } },
    async () => {
      const applicant = completedSession.participants.find(
        ({ participantStatus }) => participantStatus === 'PENDING',
      );
      if (isNil(applicant)) throw new Error('承認待ちの参加者が要ります');
      for (const { viewerId, session } of [
        { viewerId: mockCreator.userId, session: cancelledSession },
        {
          viewerId: mockCreator.userId,
          session: { ...completedSession, scenarioId: null, scenario: null },
        },
        { viewerId: 'stranger', session: completedSession },
        { viewerId: applicant.userId, session: completedSession },
        { viewerId: null, session: completedSession },
      ]) {
        vi.mocked(getPageViewerId).mockResolvedValue(viewerId);
        vi.mocked(getSessionDetail).mockResolvedValue(ok(session));
        await expect(loadOwn()).resolves.toBeNull();
      }
      expect(getOwnReview).not.toHaveBeenCalled();
    },
  );

  it(
    'GM と PL のレビューだけをセッションに結び付け、作成しただけの人と観戦した人のレビューは結び付けない',
    {
      meta: { criteria: ['sessions.history.detail.review-viewers'] },
    },
    async () => {
      const participants = completedSession.participants.filter(
        ({ participantStatus }) => participantStatus === 'CONFIRMED',
      );
      const player = participants.find(
        ({ participantType }) => participantType === 'PLAYER',
      );
      if (isNil(player)) throw new Error('確定した PL が要ります');
      const spectator = {
        ...player,
        userId: 'spectator',
        participantType: 'SPECTATOR' as const,
      };
      vi.mocked(getSessionDetail).mockResolvedValue(
        ok({ ...completedSession, participants: [...participants, spectator] }),
      );
      for (const [viewerId, sessionId] of [
        [mockKeeper.userId, id],
        [player.userId, id],
        [mockCreator.userId, undefined],
        [spectator.userId, undefined],
      ] as const) {
        vi.mocked(getPageViewerId).mockResolvedValue(viewerId);
        const own = await loadOwn();
        expect(own).toMatchObject({ review: null });
        expect(own).toHaveProperty('sessionId', sessionId);
      }
    },
  );

  it('中止したセッションでは、主催者でも振り返りを読み込まず、節を出さない', async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(ok(cancelledSession));

    await expect(loadEndedSessionView(id)).resolves.toMatchObject(
      ok({ kind: 'view', view: { recap: null } }),
    );
    expect(getSessionRecap).not.toHaveBeenCalled();
  });

  it('振り返りを読み込めないと、書かれていないこととして出さず、取得元のエラーを返す', async () => {
    const error = new Error('振り返りを取得できませんでした');
    vi.mocked(getSessionRecap).mockResolvedValue(err(error));

    await expect(loadEndedSessionView(id)).resolves.toEqual(err(error));
  });

  it('シナリオのレビュー集計に失敗した場合は取得元のエラーを返す', async () => {
    const error = new Error('レビューを取得できませんでした');
    vi.mocked(getScenarioReviewStats).mockResolvedValue(err(error));

    await expect(loadEndedSessionView(id)).resolves.toEqual(err(error));
  });
});
