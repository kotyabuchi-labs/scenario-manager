import { getAllSystems } from '../adapter';
import {
  buildSessionTimeline,
  getSessionDetail,
  SessionNotFoundError,
} from './adapter';
import { hasUserAvailabilitySubmission } from './schedule/availability/adapter';

import { ParticipantStatuses, SessionVisibilities } from '@/db/enum';
import { getPageViewerId } from '@/lib/pageViewerId';
import { canViewSessionLinks } from '@/lib/sessionLinks';
import { getConfirmedTimeBlocks } from '@/lib/sessionSchedule';
import { err, ok } from '@/types/result';

import type { SessionDetail, SessionDetailView, UserRole } from '../interface';

// 申請中・却下などの未確定の参加者は、主催者と本人にだけ渡す。
const canViewParticipant = (
  participant: SessionDetail['participants'][number],
  userRole: UserRole,
  currentUserId: string | null,
) =>
  userRole === 'manager' ||
  participant.participantStatus === ParticipantStatuses.CONFIRMED.value ||
  participant.userId === currentUserId;

/** 閲覧者が利用する列だけをクライアント境界に渡す。 */
export const toSessionDetailView = (
  session: SessionDetail,
  userRole: UserRole,
  currentUserId: string | null,
): SessionDetailView => ({
  gameSessionId: session.gameSessionId,
  sessionName: session.sessionName,
  sessionPhase: session.sessionPhase,
  schedulePhase: session.schedulePhase,
  scheduleDate: session.scheduleDate,
  sessionDescription: session.sessionDescription,
  isBeginnerFriendly: session.isBeginnerFriendly,
  visibility: session.visibility,
  maxParticipantCount: session.maxParticipantCount,
  remainingSeatCount: session.remainingSeatCount,
  tools: session.tools,
  createdAt: session.createdAt,
  updatedAt: session.updatedAt,
  ...(userRole === 'manager' ? { sessionMemo: session.sessionMemo } : {}),
  scenario: session.scenario
    ? {
        scenarioId: session.scenario.scenarioId,
        name: session.scenario.name,
        minPlaytime: session.scenario.minPlaytime,
        maxPlaytime: session.scenario.maxPlaytime,
        system: session.scenario.system
          ? {
              name: session.scenario.system.name,
              color: session.scenario.system.color,
            }
          : null,
      }
    : null,
  scheduleTimeBlocks: getConfirmedTimeBlocks(
    session.schedulePhase,
    session.scheduleTimeBlocks,
  ).map(({ gameScheduleTimeBlockId, startAt, endAt }) => ({
    gameScheduleTimeBlockId,
    startAt,
    endAt,
  })),
  participants: session.participants
    .filter((participant) =>
      canViewParticipant(participant, userRole, currentUserId),
    )
    .map((participant) => ({
      userId: participant.userId,
      participantType: participant.participantType,
      participantStatus: participant.participantStatus,
      characterSheetUrl:
        userRole === 'manager' || participant.userId === currentUserId
          ? participant.characterSheetUrl
          : null,
      hasCharacterSheet: participant.hasCharacterSheet,
      user: {
        userId: participant.user.userId,
        userName: participant.user.userName,
        nickname: participant.user.nickname,
        image: participant.user.image,
      },
    })),
  links: canViewSessionLinks(userRole, session.participants, currentUserId)
    ? session.links.map(
        ({
          linkId,
          linkType,
          url,
          label,
          sessionId,
          createdAt,
          updatedAt,
        }) => ({
          linkId,
          linkType,
          url,
          label,
          sessionId,
          createdAt,
          updatedAt,
        }),
      )
    : [],
  keeper: session.keeper
    ? { userId: session.keeper.userId, userName: session.keeper.userName }
    : null,
  creator: {
    userId: session.creator.userId,
    userName: session.creator.userName,
  },
});

/** 閲覧者の役割を判定し、フォロワー限定セッションの公開範囲を適用する。 */
export const resolveSessionViewer = (
  session: SessionDetail,
  currentUserId: string | null,
) => {
  const isManager =
    currentUserId !== null &&
    (session.keeper?.userId === currentUserId ||
      session.creator.userId === currentUserId);
  const participant = currentUserId
    ? session.participants.find((p) => p.userId === currentUserId)
    : undefined;
  const userRole: UserRole = isManager
    ? 'manager'
    : participant
      ? 'participant'
      : 'guest';
  // フォローの仕組みがまだ無いため、フォロワー限定は作成者・GM・参加者だけに見せる。
  // それ以外の人には、存在を明かさないよう見つからないとして返す。
  if (
    session.visibility === SessionVisibilities.FOLLOWERS_ONLY.value &&
    userRole === 'guest'
  )
    return err(new SessionNotFoundError());
  return ok({ userRole, participant });
};

export const loadSessionDetailView = async (id: string) => {
  const currentUserId = await getPageViewerId();
  const [detail, systems] = await Promise.all([
    getSessionDetail(id, currentUserId !== null),
    getAllSystems(),
  ]);
  if (!detail.success) return err(detail.error);
  if (!systems.success) return err(systems.error);
  const session = detail.data;
  const viewer = resolveSessionViewer(session, currentUserId);
  if (!viewer.success) return viewer;
  const { userRole, participant } = viewer.data;
  const availability = currentUserId
    ? await hasUserAvailabilitySubmission(id, currentUserId)
    : ok(false);
  if (!availability.success) return err(availability.error);
  return ok({
    session: toSessionDetailView(session, userRole, currentUserId),
    timeline: buildSessionTimeline({
      ...session,
      participants: session.participants.filter((participant) =>
        canViewParticipant(participant, userRole, currentUserId),
      ),
    }),
    systems: systems.data,
    currentUserId,
    userRole,
    participantStatus:
      userRole === 'participant' ? participant?.participantStatus : undefined,
    hasAvailabilitySubmission: availability.data,
  });
};
