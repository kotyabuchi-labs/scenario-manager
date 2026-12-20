import { isEmpty, isNil } from 'ramda';

import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';

import type { SessionParticipantView } from '../../../interface';

const hasSheet = ({
  hasCharacterSheet,
  characterSheetUrl,
}: SessionParticipantView) =>
  hasCharacterSheet ??
  (!isNil(characterSheetUrl) && !isEmpty(characterSheetUrl));

/**
 * キャラシの登録を促す相手（確定したプレイヤーのうちキャラシが未登録の人）の数。
 * 促す本人は数えない。サーバーの RPC が通知を作る相手と同じ条件にする。
 */
export const countPendingCharacterSheets = (
  participants: SessionParticipantView[],
  currentUserId: string | null,
) =>
  participants.filter(
    (participant) =>
      participant.participantType === ParticipantTypes.PLAYER.value &&
      participant.participantStatus === ParticipantStatuses.CONFIRMED.value &&
      participant.userId !== currentUserId &&
      !hasSheet(participant),
  ).length;
