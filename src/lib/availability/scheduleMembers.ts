import { ParticipantTypes } from '@/db/enum';
import { WITHDRAWN_USER_NAME } from '@/lib/withdrawnUser';

import type { ScheduleMember } from '@/app/(main)/sessions/[id]/schedule/availability/interface';
import type { Tables } from '@/db/types';

type ScheduleParticipant = Pick<
  Tables<'session_participants'>,
  'user_id' | 'participant_type'
>;

type BuildScheduleMembersInput = {
  participants: readonly ScheduleParticipant[];
  /** 主催の印は作成者に付ける。参加していない作成者は、主催者の間だけ対象に入れる */
  session: Pick<Tables<'game_sessions'>, 'created_by_id' | 'manager_ids'>;
  userNames: ReadonlyMap<ScheduleMember['userId'], ScheduleMember['userName']>;
  submittedUserIds: ReadonlySet<ScheduleMember['userId']>;
  currentUserId: ScheduleMember['userId'] | null;
};

const PARTICIPANT_TYPE_ORDER = {
  KEEPER: 0,
  PLAYER: 1,
  SPECTATOR: 2,
} satisfies Record<ScheduleMember['participantType'], number>;

/** 確定済みの参加者と主催者からスケジュールの対象者を組み立てる。 */
export const buildScheduleMembers = ({
  participants,
  session,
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
  const hostUserId = session.created_by_id;
  // GM に外された作成者は、主催者でも参加者でもないので対象に入れない
  if (
    session.manager_ids.includes(hostUserId) &&
    !participantTypes.has(hostUserId)
  ) {
    participantTypes.set(hostUserId, ParticipantTypes.KEEPER.value);
  }

  return Array.from(participantTypes, ([userId, participantType]) => ({
    userId,
    userName: userNames.get(userId) ?? WITHDRAWN_USER_NAME,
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
