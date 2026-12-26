import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';

import type { SessionParticipantRow } from '@/db/helpers';

/** その人が、参加が確定しているただ1人の GM か。抜けるとセッションの GM がいなくなる。 */
export const isLastKeeper = (
  participants: readonly Pick<
    SessionParticipantRow,
    'userId' | 'participantStatus' | 'participantType'
  >[],
  userId: string | null,
): boolean => {
  const keepers = participants.filter(
    ({ participantStatus, participantType }) =>
      participantStatus === ParticipantStatuses.CONFIRMED.value &&
      participantType === ParticipantTypes.KEEPER.value,
  );
  return keepers.length === 1 && keepers[0]?.userId === userId;
};
