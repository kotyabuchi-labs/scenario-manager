import { useId } from 'react';
import { millisecondsInDay } from 'date-fns/constants';
import { isNil } from 'ramda';

import { formatSessionDetailTime } from '../../formatSessionDetailTime';
import * as styles from './styles';

import { Progress } from '@/components/elements/progress/progress';
import {
  ParticipantStatuses,
  ParticipantTypes,
  SessionPhases,
} from '@/db/enum';
import { formatSessionDateLong } from '@/lib/sessionSchedule';

import type { SessionScheduleRow } from '@/lib/sessionSchedule';
import type { SessionDetailView, UserRole } from '../../../interface';

type SessionCountdownCardProps = {
  session: Pick<
    SessionDetailView,
    'sessionPhase' | 'maxParticipantCount' | 'participants'
  >;
  schedule: SessionScheduleRow | null;
  /** 日本時間の今日（YYYY-MM-DD）。 */
  today: string;
  confirmedCount: number;
  userRole: UserRole;
};

/** 次の開催と、参加者の準備状況を表示する。 */
export const SessionCountdownCard = ({
  session: { sessionPhase, maxParticipantCount, participants },
  schedule,
  today,
  confirmedCount,
  userRole,
}: SessionCountdownCardProps) => {
  const titleId = useId();

  if (
    sessionPhase === SessionPhases.IN_PROGRESS.value ||
    sessionPhase === SessionPhases.COMPLETED.value ||
    sessionPhase === SessionPhases.CANCELLED.value ||
    (!isNil(schedule) && schedule.date < today)
  ) {
    return null;
  }

  const daysUntil = isNil(schedule)
    ? null
    : (Date.parse(schedule.date) - Date.parse(today)) / millisecondsInDay;
  const confirmedPlayers =
    userRole === 'manager'
      ? participants.filter(
          ({ participantType, participantStatus }) =>
            participantType === ParticipantTypes.PLAYER.value &&
            participantStatus === ParticipantStatuses.CONFIRMED.value,
        )
      : [];
  const submittedCount = confirmedPlayers.filter(
    ({ hasCharacterSheet, characterSheetUrl }) =>
      hasCharacterSheet ?? Boolean(characterSheetUrl),
  ).length;

  return (
    <section aria-labelledby={titleId} className={styles.card}>
      <h2 id={titleId} className={styles.title}>
        {isNil(schedule) ? '開催日程' : '開催まで'}
      </h2>
      <p className={styles.countdown}>
        {isNil(daysUntil) ? (
          '未定'
        ) : daysUntil === 0 ? (
          '今日'
        ) : (
          <>
            <span className={styles.days}>{daysUntil}</span>日
          </>
        )}
      </p>
      {isNil(schedule) ? null : (
        <p className={styles.schedule}>
          <time dateTime={schedule.date}>
            {formatSessionDateLong(schedule.date)}
          </time>{' '}
          {formatSessionDetailTime(schedule)}
        </p>
      )}
      <div>
        <p className={styles.metric}>
          参加確定{' '}
          <strong>
            {confirmedCount}
            {maxParticipantCount > 0 ? ` / ${maxParticipantCount}` : ''}人
          </strong>
        </p>
        {maxParticipantCount > 0 ? (
          <div className={styles.bar} aria-hidden="true">
            <Progress
              value={Math.min(confirmedCount, maxParticipantCount)}
              max={maxParticipantCount}
              showValue={false}
            />
          </div>
        ) : null}
      </div>
      {userRole === 'manager' ? (
        <p className={styles.metric}>
          キャラシ提出{' '}
          <strong>
            {submittedCount} / {confirmedPlayers.length}人
          </strong>
        </p>
      ) : null}
    </section>
  );
};
