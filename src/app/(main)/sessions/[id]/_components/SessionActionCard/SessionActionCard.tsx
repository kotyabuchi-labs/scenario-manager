'use client';

import { useId } from 'react';
import { Check } from '@phosphor-icons/react/ssr';

import { SessionActions } from '../SessionActions';
import { getAvailableSessionActions } from '../sessionActionsModel';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { Card } from '@/components/elements/card/card';
import { ParticipantStatuses } from '@/db/enum';

import type { SessionActionsProps } from '../SessionActions';

type SessionActionCardProps = Omit<SessionActionsProps, 'placement'>;

/** 参加者・ゲストの状態と、現在使える操作をまとめて表示する。 */
export const SessionActionCard = ({
  onEditCapacity,
  ...actionProps
}: SessionActionCardProps) => {
  const headingId = useId();
  const { session, userRole, participantStatus, hasAvailabilitySubmission } =
    actionProps;
  if (userRole === 'manager') return null;

  const actions = getAvailableSessionActions(
    session.sessionPhase,
    session.schedulePhase,
    userRole,
    participantStatus,
    session.gameSessionId,
    hasAvailabilitySubmission,
  );
  if (actions.length === 0) return null;

  const isGuest = userRole === 'guest';
  const isPending = participantStatus === ParticipantStatuses.PENDING.value;
  const canSubmitSchedule = actions.some(({ id }) => id === 'schedule-respond');
  const heading = isGuest
    ? '参加を申請する'
    : isPending
      ? '承認待ち'
      : '参加中のセッション';

  return (
    <Card asChild padding="none">
      <section
        aria-labelledby={headingId}
        className={styles.card}
        data-session-action-card
      >
        <div className={styles.card_heading}>
          <h2 id={headingId} className={styles.card_title}>
            {heading}
          </h2>
          {isGuest && session.maxParticipantCount > 0 ? (
            <p className={styles.card_hint}>
              {session.remainingSeatCount > 0
                ? `あと${session.remainingSeatCount}人募集中`
                : '満席'}
            </p>
          ) : null}
          {canSubmitSchedule && hasAvailabilitySubmission ? (
            <Badge
              size="xs"
              variant="success"
              icon={<Check size={12} aria-hidden="true" />}
              className={styles.card_badge}
            >
              スケジュール提出済み
            </Badge>
          ) : null}
        </div>
        <SessionActions
          {...actionProps}
          onEditCapacity={onEditCapacity}
          placement="card"
        />
      </section>
    </Card>
  );
};

export type { SessionActionCardProps };
