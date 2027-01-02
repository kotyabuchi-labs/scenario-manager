import { isNil } from 'ramda';

import {
  getOwnReview,
  getScenarioReviewStats,
  getUserScenarioPreference,
} from '../../../scenarios/[id]/adapter';
import { getSessionDetail } from '../../[id]/adapter';
import { resolveSessionViewer } from '../../[id]/viewModel';
import { participantName } from '../../participantName';
import { getSessionRecap } from './adapter';
import { isEmptyRecap } from './schema';

import {
  ParticipantStatuses,
  ParticipantTypes,
  SessionPhases,
} from '@/db/enum';
import { calcTotalTimeBlockMinutes } from '@/lib/availability/timeBlockUtils';
import { getAppLogger } from '@/lib/logger';
import { getPageViewerId } from '@/lib/pageViewerId';
import { getFirstSessionSchedule } from '@/lib/sessionSchedule';
import { WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';
import { ok } from '@/types/result';

import type { Result } from '@/types/result';
import type { EndedSessionView } from './interface';

const logger = getAppLogger(['app', 'sessions']);

type EndedSessionRoute =
  | { kind: 'redirect' }
  | { kind: 'view'; view: EndedSessionView };

/** 自分のレビューと、投稿のときに確かめるプレイ済みを読み込む。 */
const loadOwnReview = async (
  scenarioId: string,
  userId: string,
  sessionId: string | undefined,
): Promise<EndedSessionView['ownReview']> => {
  const [review, preference] = await Promise.all([
    getOwnReview(scenarioId, userId),
    getUserScenarioPreference(scenarioId, userId),
  ]);
  if (!review.success) {
    logger.error`過去のセッションの自分のレビューを取得できませんでした: ${review.error}`;
    return 'unavailable';
  }
  if (!preference.success) {
    logger.error`過去のセッションのプレイ済みを取得できませんでした: ${preference.error}`;
  }
  return {
    review: review.data,
    isPlayed: preference.success ? (preference.data?.isPlayed ?? false) : null,
    sessionId,
  };
};

/** 結果と振り返りを読み込む。何も書かれていなければ、書ける人にだけ節を出す。 */
const loadRecap = async (
  sessionId: string,
  canEdit: boolean,
): Promise<Result<EndedSessionView['recap']>> => {
  const result = await getSessionRecap(sessionId);
  if (!result.success) return result;
  const recap = result.data;
  if (isNil(recap)) return ok(null);
  return ok(isEmptyRecap(recap) && !canEdit ? null : { ...recap, canEdit });
};

/** 完了・中止のセッションの履歴詳細を組み立てる。 */
export const loadEndedSessionView = async (
  id: string,
): Promise<Result<EndedSessionRoute>> => {
  const currentUserId = await getPageViewerId();
  const result = await getSessionDetail(id, !isNil(currentUserId));
  if (!result.success) return result;

  const session = result.data;

  const { sessionPhase, scheduleDate, scheduleTimeBlocks } = session;
  if (
    sessionPhase !== SessionPhases.COMPLETED.value &&
    sessionPhase !== SessionPhases.CANCELLED.value
  ) {
    return ok({ kind: 'redirect' });
  }

  const participants = session.participants
    .filter(
      ({ participantStatus }) =>
        participantStatus === ParticipantStatuses.CONFIRMED.value,
    )
    .map((participant) => ({
      userId: participant.userId,
      participantType: participant.participantType,
      nickname: participantName(participant),
      image: participant.user?.image ?? null,
    }));
  const gm = session.keeper ?? session.creator;
  const gmParticipant = participants.find(({ userId }) => userId === gm.userId);

  const { participant, userRole } = resolveSessionViewer(
    session,
    currentUserId,
  );
  const confirmedRole =
    participant?.participantStatus === ParticipantStatuses.CONFIRMED.value
      ? participant.participantType
      : null;
  const viewerRole =
    !isNil(currentUserId) && currentUserId === session.keeperId
      ? ParticipantTypes.KEEPER.value
      : (confirmedRole ?? (userRole === 'manager' ? 'host' : null));

  // 完了したセッションに関わった人だけが、振り返りを読み、レビューを書ける
  const isCompletedMember =
    sessionPhase === SessionPhases.COMPLETED.value && !isNil(viewerRole);
  const scenarioId = session.scenario?.scenarioId;
  const [stats, recap, ownReview] = await Promise.all([
    isNil(scenarioId) ? ok(null) : getScenarioReviewStats(scenarioId),
    isCompletedMember
      ? loadRecap(session.gameSessionId, userRole === 'manager')
      : ok(null),
    isCompletedMember && !isNil(scenarioId) && !isNil(currentUserId)
      ? loadOwnReview(
          scenarioId,
          currentUserId,
          viewerRole === ParticipantTypes.KEEPER.value ||
            viewerRole === ParticipantTypes.PLAYER.value
            ? session.gameSessionId
            : undefined,
        )
      : null,
  ]);
  if (!stats.success) return stats;
  if (!recap.success) return recap;

  let scenario: EndedSessionView['scenario'] = null;
  if (!isNil(session.scenario) && !isNil(stats.data)) {
    const { name, scenarioImageUrl, minPlaytime, maxPlaytime, system } =
      session.scenario;
    scenario = {
      scenarioId: session.scenario.scenarioId,
      name,
      scenarioImageUrl,
      minPlaytime,
      maxPlaytime,
      system: system?.name ? { name: system.name, color: system.color } : null,
      ...stats.data,
    };
  }

  const schedule = getFirstSessionSchedule(scheduleTimeBlocks, scheduleDate);
  const durationMinutes =
    sessionPhase === SessionPhases.COMPLETED.value &&
    scheduleTimeBlocks.length > 0
      ? calcTotalTimeBlockMinutes(scheduleTimeBlocks)
      : null;

  return ok({
    kind: 'view',
    view: {
      gameSessionId: session.gameSessionId,
      sessionName: session.sessionName,
      sessionPhase,
      completedAt: session.completedAt,
      schedule: isNil(schedule)
        ? null
        : { date: schedule.date, durationMinutes },
      scenario,
      gm: {
        userId: gm.userId,
        userName: gm.userName,
        displayName:
          gmParticipant?.nickname ?? gm.userName ?? WITHDRAWN_USER_NAME,
        image: gmParticipant?.image ?? null,
      },
      participants,
      viewerRole,
      currentUserId,
      recap: recap.data,
      ownReview,
    },
  });
};
