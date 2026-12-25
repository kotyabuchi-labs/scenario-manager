import { ParticipantTypes } from '@/db/enum';

import type { Enums } from '@/db/types';

type ParticipantTypeOption = {
  value: Enums<'participant_type'>;
  label: string;
  description: string;
};

const PARTICIPANT_TYPE_OPTIONS: readonly ParticipantTypeOption[] = [
  {
    value: ParticipantTypes.KEEPER.value,
    label: ParticipantTypes.KEEPER.shortLabel,
    description: 'このセッションの GM を担当します',
  },
  {
    value: ParticipantTypes.PLAYER.value,
    label: ParticipantTypes.PLAYER.label,
    description: 'キャラクターを操作して参加します',
  },
  {
    value: ParticipantTypes.SPECTATOR.value,
    label: ParticipantTypes.SPECTATOR.label,
    description: '席は使わず、観戦者として参加します',
  },
];

/** 募集の GM の有無に応じて、参加申請・参加者の追加で選べる参加タイプを返す。 */
export const getParticipantTypeOptions = (
  hasKeeper: boolean,
): readonly ParticipantTypeOption[] =>
  hasKeeper
    ? PARTICIPANT_TYPE_OPTIONS.filter(
        ({ value }) => value !== ParticipantTypes.KEEPER.value,
      )
    : PARTICIPANT_TYPE_OPTIONS;
