import { useId } from 'react';
import { isNil } from 'ramda';

import * as styles from '../styles';
import { SeatMeter } from './SeatMeter';

import { SessionPhaseBadge } from '@/components/blocks/SessionPhaseBadge';
import { Card } from '@/components/elements/card/card';
import {
  formatSessionDateLong,
  formatSessionTime,
  toSessionSchedule,
} from '@/lib/sessionSchedule';

import type { ApplicationSessionSummary } from '../interface';

type SessionSummaryCardProps = {
  summary: ApplicationSessionSummary;
  occupied: number;
  spectatorCount: number;
};

/** セッションの状態、最初の開催日程、プレイヤーの席と観戦者の人数を表示する。 */
export const SessionSummaryCard = ({
  summary,
  occupied,
  spectatorCount,
}: SessionSummaryCardProps) => {
  const titleId = useId();
  const [schedule] = toSessionSchedule(
    summary.scheduleTimeBlocks,
    summary.scheduleDate,
  );

  return (
    <Card asChild padding="none" className={styles.summary_card}>
      <section aria-labelledby={titleId}>
        <SessionPhaseBadge phase={summary.sessionPhase} />
        <h2 id={titleId} className={styles.summary_title}>
          {summary.sessionName}
        </h2>
        <p className={styles.summary_date}>
          {isNil(schedule)
            ? '日程は未定です'
            : `${formatSessionDateLong(schedule.date)}${formatSessionTime(schedule)}`}
        </p>
        <SeatMeter max={summary.maxParticipantCount} occupied={occupied} />
        <p className={styles.summary_spectators}>
          観戦者 {spectatorCount}人（席は使いません）
        </p>
      </section>
    </Card>
  );
};
