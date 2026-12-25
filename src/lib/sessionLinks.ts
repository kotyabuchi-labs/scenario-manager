import { ParticipantStatuses } from '@/db/enum';

import type { UserRole } from '@/app/(main)/sessions/interface';

// 会場・ツールのリンクは、主催者と参加が確定した人だけに見せる。
// DB の session_links_select ポリシーと同じ条件にする。
export const canViewSessionLinks = (
  userRole: UserRole,
  participants: readonly { userId: string; participantStatus: string }[],
  currentUserId: string | null,
): boolean =>
  userRole === 'manager' ||
  participants.some(
    (participant) =>
      participant.userId === currentUserId &&
      participant.participantStatus === ParticipantStatuses.CONFIRMED.value,
  );
