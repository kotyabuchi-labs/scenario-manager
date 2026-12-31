import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';

import type { SessionParticipantRow } from '@/db/helpers';
import type { SessionDetail } from './interface';

/** プレイヤーの席が埋まっているか。上限が 0 なら人数を決めていないので埋まらない。 */
export const isSessionFull = ({
  maxParticipantCount,
  remainingSeatCount,
}: Pick<SessionDetail, 'maxParticipantCount' | 'remainingSeatCount'>) =>
  maxParticipantCount > 0 && remainingSeatCount <= 0;

/** 満席のときに、埋まった席の数と上限を伝える札の文字（例: 満席 4 / 4）。空きがあれば null。 */
export const getFullSeatLabel = (
  session: Pick<SessionDetail, 'maxParticipantCount' | 'remainingSeatCount'>,
): string | null => {
  if (!isSessionFull(session)) return null;
  const { maxParticipantCount, remainingSeatCount } = session;
  return `満席 ${maxParticipantCount - remainingSeatCount} / ${maxParticipantCount}`;
};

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
