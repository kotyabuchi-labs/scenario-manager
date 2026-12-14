import { canSubmitAvailabilityInCurrentPhase } from './[id]/scheduleFlowGuards';

import { ParticipantStatuses } from '@/db/enum';

import type { UpcomingSession } from './interface';

/** 参加予定カードで優先して案内する行動を選ぶ。 */
export const getSessionCardActionLabel = ({
  isHost,
  sessionPhase,
  schedulePhase,
  myParticipantStatus,
  pendingApplicationCount,
  hasAvailabilitySubmission,
}: Pick<
  UpcomingSession,
  | 'isHost'
  | 'sessionPhase'
  | 'schedulePhase'
  | 'myParticipantStatus'
  | 'pendingApplicationCount'
  | 'hasAvailabilitySubmission'
>): UpcomingSession['actionLabel'] => {
  if (isHost && pendingApplicationCount > 0) return '申請を確認';
  if (
    !hasAvailabilitySubmission &&
    (isHost || myParticipantStatus === ParticipantStatuses.CONFIRMED.value) &&
    canSubmitAvailabilityInCurrentPhase(sessionPhase, schedulePhase)
  ) {
    return 'スケジュールを提出';
  }
  if (myParticipantStatus === ParticipantStatuses.PENDING.value)
    return '承認待ち';
  return '詳細を見る';
};
