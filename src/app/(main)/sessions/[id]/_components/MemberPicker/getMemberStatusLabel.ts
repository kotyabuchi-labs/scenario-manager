import { ParticipantStatuses } from '@/db/enum';

import type { SessionParticipantView } from '../../../interface';

/** すでに参加者の一覧にいる利用者の状態。選べるなら null */
export const getMemberStatusLabel = (
  participants: SessionParticipantView[],
  targetUserId: string,
) => {
  const status = participants.find(
    ({ userId }) => userId === targetUserId,
  )?.participantStatus;
  if (status === ParticipantStatuses.CONFIRMED.value) return '参加中';
  if (status === ParticipantStatuses.PENDING.value) return '申請中';
  return null;
};
