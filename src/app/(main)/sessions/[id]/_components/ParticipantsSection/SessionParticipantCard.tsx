import * as styles from '../../styles';
import { CharacterSheetEdit } from './CharacterSheetEdit';

import { ParticipantCard } from '@/components/blocks/ParticipantCard';
import { ParticipantTypes } from '@/db/enum';

import type { SessionParticipantView } from '../../../interface';

type SessionParticipantCardProps = {
  sessionId: string;
  participant: SessionParticipantView;
  isCurrentUser: boolean;
  isSessionCreator: boolean;
  isManager?: boolean;
};

export const SessionParticipantCard = ({
  sessionId,
  participant,
  isCurrentUser,
  isSessionCreator,
  isManager = false,
}: SessionParticipantCardProps) => {
  const { user, participantType, characterSheetUrl } = participant;
  const displayName = user.nickname || user.userName;
  const isPlayer = participantType === ParticipantTypes.PLAYER.value;
  const hasCharacterSheet =
    participant.hasCharacterSheet ?? Boolean(characterSheetUrl);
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
      image={user.image}
      participantType={participantType}
      isHost={isSessionCreator}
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
    />
  );
};
