import { isNil } from 'ramda';

import { formatSessionDetailTime } from '../../formatSessionDetailTime';
import { StatTiles } from './StatTiles';
import * as styles from './styles';

import { SessionSchedule } from '@/components/blocks/SessionSchedule';
import { formatPlaytime } from '@/lib/formatters';
import { formatSessionDateLong } from '@/lib/sessionSchedule';

import type { SessionScheduleRow } from '@/lib/sessionSchedule';
import type { SessionDetailView } from '../../../interface';

type SessionStatsProps = {
  session: Pick<SessionDetailView, 'maxParticipantCount' | 'scenario'>;
  schedule: SessionScheduleRow | null;
  schedules?: SessionScheduleRow[];
  confirmedCount: number;
};

/** 開催日程、参加者数、シナリオの想定時間を並べる。 */
export const SessionStats = ({
  session: { maxParticipantCount, scenario },
  schedule,
  schedules = [],
  confirmedCount,
}: SessionStatsProps) => {
  const minPlaytime = scenario?.minPlaytime ?? null;
  const maxPlaytime = scenario?.maxPlaytime ?? null;
  const stats = [
    {
      label: '開催日',
      value: isNil(schedule) ? '未定' : formatSessionDateLong(schedule.date),
    },
    {
      label: '時間',
      value:
        (isNil(schedule) ? '' : formatSessionDetailTime(schedule)) || '未定',
    },
    {
      label: '参加者',
      value:
        maxParticipantCount > 0
          ? `${confirmedCount} / ${maxParticipantCount}人`
          : `${confirmedCount}人`,
    },
    {
      label: '想定時間',
      value:
        isNil(minPlaytime) && isNil(maxPlaytime)
          ? '—'
          : formatPlaytime(minPlaytime, maxPlaytime),
    },
  ];

  return (
    <div>
      <StatTiles items={stats} />
      {schedules.length > 1 && (
        <details className={styles.fullSchedule}>
          <summary>全{schedules.length}件の開催日程</summary>
          <SessionSchedule rows={schedules} />
        </details>
      )}
    </div>
  );
};
