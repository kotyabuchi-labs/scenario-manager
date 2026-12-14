import * as styles from './styles';

import {
  formatSessionDate,
  formatSessionTime,
  type SessionScheduleRow,
} from '@/lib/sessionSchedule';

type SessionScheduleProps = {
  rows: SessionScheduleRow[];
  emptyLabel?: string;
  size?: 'compact' | 'detail';
};

export const SessionSchedule = ({
  rows,
  emptyLabel = '日程未確定',
  size = 'compact',
}: SessionScheduleProps) => {
  if (rows.length === 0) return <span>{emptyLabel}</span>;
  return (
    <ul className={styles.list}>
      {rows.map((row, index) => (
        <li
          key={`${row.date}-${row.startTime}-${row.endTime}-${index}`}
          className={styles.row({ size })}
        >
          <span>{formatSessionDate(row.date)}</span>
          <span>{formatSessionTime(row)}</span>
        </li>
      ))}
    </ul>
  );
};

export type { SessionScheduleProps };
