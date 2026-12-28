'use client';

import { useId, useRef, useState } from 'react';
import { Users } from '@phosphor-icons/react/ssr';
import { usePathname, useSearchParams } from 'next/navigation';

import { countConfirmedParticipants } from '../../../participantCount';
import { sessionSubpageHref } from '../../../routeState';
import { isEndedPhase } from '../../../sessionPhase';
import { isLastKeeper } from '../../lastKeeper';
import * as styles from '../../styles';
import { AddParticipantDialog } from './AddParticipantDialog';
import { ParticipantMenu } from './ParticipantMenu';
import { PlayerSlotSelect } from './PlayerSlotSelect';
import { countPendingCharacterSheets } from './pendingCharacterSheets';
import {
  describeSlot,
  listSlotHolders,
  participantName,
} from './playerSlotAssignments';
import {
  RemoveParticipantDialog,
  type RemoveParticipantTarget,
} from './RemoveParticipantDialog';
import { RequestCharacterSheetsButton } from './RequestCharacterSheetsButton';
import { SessionParticipantCard } from './SessionParticipantCard';
import { usePlayerSlots } from './usePlayerSlots';

import { ParticipantCard } from '@/components/blocks/ParticipantCard';
import { LinkButton } from '@/components/elements/link-button';
import { ParticipantStatuses, SessionPhases } from '@/db/enum';
import { countPlayerSlots } from '@/lib/playerSlots';
import { underlineLabel } from '@/styles/interaction';

import type { SessionParticipantView, UserRole } from '../../../interface';
import type { SessionPhase } from '../../../sessionPhase';

type ParticipantsSectionProps = {
  participants: SessionParticipantView[];
  userRole: UserRole;
  currentUserId: string | null;
  maxPlayer: number;
  creatorUserId: string;
  keeperUserId: string | null;
  sessionId: string;
  sessionPhase: SessionPhase;
  isFull: boolean;
  remainingSeatCount: number | null;
  /** プレイヤーの PC 番号を選べる人（進行役）か */
  canAssignPlayerSlots: boolean;
};

const participantOrder = { KEEPER: 0, PLAYER: 1, SPECTATOR: 2 };

export const ParticipantsSection = ({
  participants,
  userRole,
  currentUserId,
  maxPlayer,
  creatorUserId,
  keeperUserId,
  sessionId,
  sessionPhase,
  isFull,
  remainingSeatCount,
  canAssignPlayerSlots,
}: ParticipantsSectionProps) => {
  const titleId = useId();
  const slotHintId = useId();
  const { assignments, selectSlot } = usePlayerSlots(sessionId, participants);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [removeTarget, setRemoveTarget] =
    useState<RemoveParticipantTarget | null>(null);
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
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
  const isEnded = isEndedPhase(sessionPhase);
  const canChangeMembers = isManager && !isEnded;
  const slotHolders = listSlotHolders(participants);
  const canSelectSlots =
    canAssignPlayerSlots && !isEnded && slotHolders.length > 0;
  // 席を減らしたあとも、割り当て済みの番号は選択肢に残す
  const slotCount = Math.max(
    countPlayerSlots({
      maxParticipantCount: maxPlayer,
      remainingSeatCount,
      confirmedPlayerCount: slotHolders.length,
    }),
    ...assignments.map(({ slot }) => slot),
  );

  const openRemoveDialog = (participant: SessionParticipantView) => {
    const { userId } = participant;
    setRemoveTarget({
      userId,
      name: participantName(participant),
      isLastKeeper: isLastKeeper(participants, userId),
      isCreator: userId === creatorUserId,
    });
    setIsRemoveOpen(true);
  };

  return (
    <section className={styles.detailSection} aria-labelledby={titleId}>
      <div className={styles.sectionHeadingRow}>
        <h2
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className={styles.sectionTitle}
        >
          参加者
        </h2>
        <span className={styles.participants_count}>{countLabel}</span>
        {canChangeMembers && (
          <div className={styles.participants_actions}>
            {isBeforeSession && (
              <>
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
              </>
            )}
            <AddParticipantDialog
              sessionId={sessionId}
              participants={participants}
              hasKeeper={keeperUserId !== null}
              isFull={isFull}
            />
          </div>
        )}
      </div>

      {canSelectSlots && (
        <p id={slotHintId} className={styles.participants_slotHint}>
          PLごとに、担当するPC（HO）の番号を選びます。DiscordのPC別・密談チャンネルの権限は、この番号で決まります。未割り当てのPLは、参加が確定した順に空いている番号へ入ります。同じ番号は1人だけで、重なっているあいだは保存されません。番号はGMと本人にだけ見え、ほかのPLや観戦者には見えません。
        </p>
      )}

      {sortedParticipants.length > 0 || vacantSeats.length > 0 ? (
        <ul className={styles.participants_list}>
          {sortedParticipants.map((participant) => {
            const { slot, owners, overlappingNames } = describeSlot(
              slotHolders,
              assignments,
              participant.userId,
            );
            const slotErrorId = `${slotHintId}-${participant.userId}`;
            return (
              <SessionParticipantCard
                key={participant.userId}
                sessionId={sessionId}
                participant={participant}
                isCurrentUser={participant.userId === currentUserId}
                isSessionCreator={participant.userId === creatorUserId}
                isManager={isManager}
                playerSlot={
                  canSelectSlots && slotHolders.includes(participant) ? (
                    <PlayerSlotSelect
                      playerName={participantName(participant)}
                      slot={slot}
                      slotCount={slotCount}
                      owners={owners}
                      isOverlapping={overlappingNames.length > 0}
                      describedBy={`${slotHintId} ${slotErrorId}`}
                      onSelect={(selected) =>
                        selectSlot(participant.userId, selected)
                      }
                    />
                  ) : (
                    slot !== null && (
                      <span className={styles.participants_slotText}>
                        PC{slot}
                      </span>
                    )
                  )
                }
                playerSlotError={
                  overlappingNames.length > 0 && (
                    <p
                      id={slotErrorId}
                      role="alert"
                      className={styles.participants_slotError}
                    >
                      PC{slot}が
                      {overlappingNames.map((name) => `${name}さん`).join('・')}
                      と重なっています
                    </p>
                  )
                }
                menu={
                  canChangeMembers && participant.userId !== currentUserId ? (
                    <ParticipantMenu
                      name={participantName(participant)}
                      onRemove={() => openRemoveDialog(participant)}
                    />
                  ) : null
                }
              />
            );
          })}
          {vacantSeats.map((seat) => (
            <ParticipantCard key={seat} variant="vacant" />
          ))}
        </ul>
      ) : (
        <p className={styles.emptyText}>まだ参加者はいません</p>
      )}
      {canChangeMembers && (
        <RemoveParticipantDialog
          sessionId={sessionId}
          target={removeTarget}
          open={isRemoveOpen}
          onOpenChange={({ open }) => setIsRemoveOpen(open)}
          onRestore={(target) => {
            setRemoveTarget(target);
            setIsRemoveOpen(true);
          }}
          headingRef={titleRef}
        />
      )}
    </section>
  );
};

export type { ParticipantsSectionProps };
