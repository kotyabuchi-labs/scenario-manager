import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';

import type { SessionParticipantRow } from '@/db/helpers';

/** 確定したキーパーとプレイヤーを参加人数に含める。 */
export const countConfirmedParticipants = (
  participants: readonly Pick<
    SessionParticipantRow,
    'participantStatus' | 'participantType'
  >[],
): number =>
  participants.filter(
    ({ participantStatus, participantType }) =>
      participantStatus === ParticipantStatuses.CONFIRMED.value &&
      participantType !== ParticipantTypes.SPECTATOR.value,
  ).length;
