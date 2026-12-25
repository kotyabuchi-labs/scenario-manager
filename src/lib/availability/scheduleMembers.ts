import { ParticipantTypes } from '@/db/enum';

import type { ScheduleMember } from '@/app/(main)/sessions/[id]/schedule/availability/interface';
import type { Tables } from '@/db/types';

type ScheduleParticipant = Pick<
  Tables<'session_participants'>,
  'user_id' | 'participant_type'
>;

type BuildScheduleMembersInput = {
  participants: readonly ScheduleParticipant[];
  hostUserId: Tables<'game_sessions'>['created_by_id'];
  userNames: ReadonlyMap<ScheduleMember['userId'], ScheduleMember['userName']>;
  submittedUserIds: ReadonlySet<ScheduleMember['userId']>;
  currentUserId: ScheduleMember['userId'] | null;
};

export const DELETED_USER_NAME = '退会済みユーザー';

const PARTICIPANT_TYPE_ORDER = {
  KEEPER: 0,
  PLAYER: 1,
  SPECTATOR: 2,
} satisfies Record<ScheduleMember['participantType'], number>;

/** 確定済みの参加者と主催者からスケジュールの対象者を組み立てる。 */
export const buildScheduleMembers = ({
  participants,
  hostUserId,
  userNames,
  submittedUserIds,
  currentUserId,
}: BuildScheduleMembersInput): ScheduleMember[] => {
  const participantTypes = new Map(
    participants.map(({ user_id, participant_type }) => [
      user_id,
      participant_type,
    ]),
  );
  if (!participantTypes.has(hostUserId)) {
    participantTypes.set(hostUserId, ParticipantTypes.KEEPER.value);
  }

  return Array.from(participantTypes, ([userId, participantType]) => ({
    userId,
    userName: userNames.get(userId) ?? DELETED_USER_NAME,
    participantType,
    isHost: userId === hostUserId,
    isCurrentUser: userId === currentUserId,
    hasSubmitted: submittedUserIds.has(userId),
    isRequired: participantType !== ParticipantTypes.SPECTATOR.value,
  })).sort(
    (a, b) =>
      Number(b.isHost) - Number(a.isHost) ||
      PARTICIPANT_TYPE_ORDER[a.participantType] -
        PARTICIPANT_TYPE_ORDER[b.participantType] ||
      a.userName.localeCompare(b.userName, 'ja'),
  );
};
