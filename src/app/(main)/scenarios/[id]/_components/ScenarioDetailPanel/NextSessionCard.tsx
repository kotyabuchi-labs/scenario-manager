import { useId } from 'react';
import Link from 'next/link';
import { isNil } from 'ramda';

import * as styles from './styles';

import { Card } from '@/components/elements/card/card';
import { Progress } from '@/components/elements/progress/progress';
import { formatSessionDateLong } from '@/lib/sessionSchedule';

import type { SessionWithKeeper } from '../../interface';

type NextSessionCardProps = {
  session: SessionWithKeeper;
};

/** 次回のセッションの日程と参加状況を表示する。 */
export const NextSessionCard = ({ session }: NextSessionCardProps) => {
  const titleId = useId();
  const {
    gameSessionId,
    sessionName,
    schedule,
    participantCount,
    maxParticipantCount,
  } = session;
  const startTime = schedule?.startTime;
  const hasCapacity = !isNil(maxParticipantCount) && maxParticipantCount > 0;

  return (
    <Card
      asChild
      className={styles.nextSession}
      overflow="visible"
      padding="none"
    >
      <section aria-labelledby={titleId}>
        <h2 id={titleId} className={styles.nextSession_title}>
          次回の開催
        </h2>
        <p className={styles.nextSession_time}>
          {isNil(startTime) ? (
            '時間未定'
          ) : (
            <time dateTime={startTime}>{startTime}</time>
          )}
        </p>
        <p className={styles.nextSession_date}>
          {isNil(schedule) ? (
            '日程未定'
          ) : (
            <time dateTime={schedule.date}>
              {formatSessionDateLong(schedule.date)}
            </time>
          )}
        </p>
        <Link
          href={`/sessions/${gameSessionId}`}
          className={styles.nextSession_link}
        >
          {sessionName}
        </Link>
        <dl className={styles.nextSession_participants}>
          <dt>参加者</dt>
          <dd className={styles.nextSession_count}>
            {hasCapacity
              ? `${participantCount} / ${maxParticipantCount}人`
              : `${participantCount}人`}
          </dd>
        </dl>
        {hasCapacity ? (
          <div aria-hidden="true">
            <Progress
              variant="bar"
              value={participantCount}
              max={maxParticipantCount}
              showValue={false}
            />
          </div>
        ) : null}
      </section>
    </Card>
  );
};
