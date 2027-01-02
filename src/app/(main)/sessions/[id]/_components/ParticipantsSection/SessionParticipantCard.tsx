import { participantName } from '../../../participantName';
import * as styles from '../../styles';
import { CharacterSheetEdit } from './CharacterSheetEdit';

import { ParticipantCard } from '@/components/blocks/ParticipantCard';
import { ParticipantTypes } from '@/db/enum';

import type { ReactNode } from 'react';
import type { SessionParticipantView } from '../../../interface';

type SessionParticipantCardProps = {
  sessionId: string;
  participant: SessionParticipantView;
  isCurrentUser: boolean;
  isSessionCreator: boolean;
  isManager?: boolean;
  /** 担当する PC の欄（進行役）か番号（終わったセッションの進行役と本人） */
  playerSlot?: ReactNode;
  /** PC 番号の重なりのエラー */
  playerSlotError?: ReactNode;
  /** 主催者のための操作のメニュー */
  menu?: ReactNode;
};

export const SessionParticipantCard = ({
  sessionId,
  participant,
  isCurrentUser,
  isSessionCreator,
  isManager = false,
  playerSlot,
  playerSlotError,
  menu,
}: SessionParticipantCardProps) => {
  const { user, participantType, characterSheetUrl, hasCharacterSheet } =
    participant;
  const displayName = participantName(participant);
  const isPlayer = participantType === ParticipantTypes.PLAYER.value;
  const showMissing =
    isPlayer && !hasCharacterSheet && (isManager || isCurrentUser);
  const status = !isPlayer
    ? 'キャラシ不要'
    : hasCharacterSheet
      ? 'キャラシあり'
      : showMissing
        ? 'キャラシ未提出'
        : 'キャラシなし';

  return (
    <ParticipantCard
      name={displayName}
      image={user?.image ?? null}
      participantType={participantType}
      isHost={isSessionCreator}
      assignment={playerSlot}
      action={menu}
      detail={
        isCurrentUser && participantType !== ParticipantTypes.KEEPER.value ? (
          <CharacterSheetEdit
            sessionId={sessionId}
            characterSheetUrl={characterSheetUrl}
            participantType={participantType}
          />
        ) : isPlayer && characterSheetUrl ? (
          <a
            href={characterSheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.participants_csLink}
          >
            キャラシあり
          </a>
        ) : (
          <span
            className={styles.participants_sheetStatus({
              missing: showMissing,
            })}
          >
            {status}
          </span>
        )
      }
      error={playerSlotError}
    />
  );
};
