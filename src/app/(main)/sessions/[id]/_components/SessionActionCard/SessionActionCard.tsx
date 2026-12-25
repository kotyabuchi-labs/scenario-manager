'use client';

import { useId } from 'react';

import { SessionActions } from '../SessionActions';
import { getAvailableSessionActions } from '../sessionActionsModel';
import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { ParticipantStatuses, SessionPhases } from '@/db/enum';

import type { SessionActionsProps } from '../SessionActions';

type SessionActionCardProps = Omit<SessionActionsProps, 'placement'>;

/** 参加者・ゲストの状態と、現在使える操作をまとめて表示する。 */
export const SessionActionCard = (actionProps: SessionActionCardProps) => {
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
  let description = '開催をお待ちください';
  if (isGuest) {
    description = '募集内容をご確認のうえお申し込みください';
  } else if (isPending) {
    description = '参加申請の承認をお待ちください';
  } else if (canSubmitSchedule) {
    description = hasAvailabilitySubmission
      ? 'スケジュールは提出済みです。日程の確定をお待ちください'
      : 'スケジュールを提出してください';
  } else if (session.sessionPhase === SessionPhases.IN_PROGRESS.value) {
    description = 'セッションは進行中です';
  }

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
          <p className={styles.card_hint}>{description}</p>
        </div>
        <SessionActions {...actionProps} placement="card" />
      </section>
    </Card>
  );
};

export type { SessionActionCardProps };
