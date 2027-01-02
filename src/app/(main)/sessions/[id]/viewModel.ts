import { getAllSystems } from '../../scenarios/adapter';
import { buildSessionTimeline, getSessionDetail } from './adapter';
import { loadChannelTemplateView } from './channelTemplateViewModel';
import { hasUserAvailabilitySubmission } from './schedule/availability/adapter';

import { ParticipantStatuses } from '@/db/enum';
import { getPageViewerId } from '@/lib/pageViewerId';
import { canViewSessionLinks } from '@/lib/sessionLinks';
import { resolveSessionMasterIds } from '@/lib/sessionMasters';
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
  managerIds: session.managerIds,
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
      playerSlot: participant.playerSlot,
      user: participant.user
        ? {
            userId: participant.user.userId,
            userName: participant.user.userName,
            nickname: participant.user.nickname,
            image: participant.user.image,
          }
        : null,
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

/** 閲覧者の役割を判定する。公開範囲は DB が守るので、読めたセッションは見せてよい。 */
export const resolveSessionViewer = (
  session: SessionDetail,
  currentUserId: string | null,
) => {
  const isManager =
    currentUserId !== null && session.managerIds.includes(currentUserId);
  const participant = currentUserId
    ? session.participants.find((p) => p.userId === currentUserId)
    : undefined;
  const userRole: UserRole = isManager
    ? 'manager'
    : participant
      ? 'participant'
      : 'guest';
  // GM がいる卓に PL として参加している作成者は、主催者でも番号を選べない
  const canAssignPlayerSlots =
    currentUserId !== null &&
    resolveSessionMasterIds(
      session.managerIds,
      session.creator.userId,
      session.participants.filter(
        ({ participantStatus }) =>
          participantStatus === ParticipantStatuses.CONFIRMED.value,
      ),
    ).includes(currentUserId);
  return { userRole, participant, canAssignPlayerSlots };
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
  const { userRole, participant, canAssignPlayerSlots } = resolveSessionViewer(
    session,
    currentUserId,
  );
  const [availability, channelTemplate] = await Promise.all([
    currentUserId
      ? hasUserAvailabilitySubmission(id, currentUserId)
      : ok(false),
    currentUserId && userRole === 'manager'
      ? loadChannelTemplateView(session, currentUserId)
      : undefined,
  ]);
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
    canAssignPlayerSlots,
    channelTemplate,
    participantStatus:
      userRole === 'participant' ? participant?.participantStatus : undefined,
    hasAvailabilitySubmission: availability.data,
  });
};
