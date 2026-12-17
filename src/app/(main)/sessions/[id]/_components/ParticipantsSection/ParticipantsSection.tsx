'use client';

import { useId } from 'react';
import { Users } from '@phosphor-icons/react/ssr';
import { usePathname, useSearchParams } from 'next/navigation';

import { countConfirmedParticipants } from '../../../participantCount';
import { sessionSubpageHref } from '../../../routeState';
import * as styles from '../../styles';
import { countPendingCharacterSheets } from './pendingCharacterSheets';
import { RequestCharacterSheetsButton } from './RequestCharacterSheetsButton';
import { SessionParticipantCard } from './SessionParticipantCard';

import { ParticipantCard } from '@/components/blocks/ParticipantCard';
import { LinkButton } from '@/components/elements/link-button';
import { ParticipantStatuses, SessionPhases } from '@/db/enum';
import { underlineLabel } from '@/styles/interaction';

import type { SessionParticipantView, UserRole } from '../../../interface';

type ParticipantsSectionProps = {
  participants: SessionParticipantView[];
  userRole: UserRole;
  currentUserId: string | null;
  maxPlayer: number;
  creatorUserId: string;
  sessionId: string;
  sessionPhase: string;
};

const participantOrder = { KEEPER: 0, PLAYER: 1, SPECTATOR: 2 };

export const ParticipantsSection = ({
  participants,
  userRole,
  currentUserId,
  maxPlayer,
  creatorUserId,
  sessionId,
  sessionPhase,
}: ParticipantsSectionProps) => {
  const titleId = useId();
  const pathname = usePathname();
  const search = useSearchParams();
  const confirmedCount = countConfirmedParticipants(participants);
  const countLabel =
    maxPlayer > 0
      ? `${confirmedCount} / ${maxPlayer}人`
      : `${confirmedCount}人`;
  const vacantSeats = Array.from(
    { length: Math.max(0, maxPlayer - confirmedCount) },
    (_, index) => `vacant-${confirmedCount + index + 1}`,
  );
  const sortedParticipants = participants
    .filter(
      ({ participantStatus }) =>
        participantStatus === ParticipantStatuses.CONFIRMED.value,
    )
    .sort(
      (a, b) =>
        participantOrder[a.participantType] -
        participantOrder[b.participantType],
    );
  const isManager = userRole === 'manager';
  // 申請の管理とキャラシの依頼は、開催前（募集中・準備中）だけ出す
  const isBeforeSession =
    sessionPhase === SessionPhases.RECRUITING.value ||
    sessionPhase === SessionPhases.PREPARATION.value;

  return (
    <section className={styles.detailSection} aria-labelledby={titleId}>
      <div className={styles.sectionHeadingRow}>
        <h2 id={titleId} className={styles.sectionTitle}>
          参加者
        </h2>
        <span className={styles.participants_count}>{countLabel}</span>
        {isManager && isBeforeSession && (
          <div className={styles.participants_actions}>
            <RequestCharacterSheetsButton
              sessionId={sessionId}
              pendingCount={countPendingCharacterSheets(
                participants,
                currentUserId,
              )}
            />
            <LinkButton
              href={sessionSubpageHref(
                'applications',
                sessionId,
                pathname,
                new URLSearchParams(search.toString()),
              )}
              variant="subtle"
              status="secondary"
              size="xs"
              className="group"
            >
              <Users size={16} aria-hidden="true" />
              <span className={underlineLabel}>申請管理</span>
            </LinkButton>
          </div>
        )}
      </div>

      {sortedParticipants.length > 0 || vacantSeats.length > 0 ? (
        <ul className={styles.participants_list}>
          {sortedParticipants.map((participant) => (
            <SessionParticipantCard
              key={participant.userId}
              sessionId={sessionId}
              participant={participant}
              isCurrentUser={participant.userId === currentUserId}
              isSessionCreator={participant.userId === creatorUserId}
              isManager={isManager}
            />
          ))}
          {vacantSeats.map((seat) => (
            <ParticipantCard key={seat} variant="vacant" />
          ))}
        </ul>
      ) : (
        <p className={styles.emptyText}>まだ参加者はいません</p>
      )}
    </section>
  );
};

export type { ParticipantsSectionProps };
