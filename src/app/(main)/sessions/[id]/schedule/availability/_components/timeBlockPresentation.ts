import { format } from 'date-fns';
import { ja } from 'date-fns/locale';
import { isNil } from 'ramda';

import { ParticipantTypes } from '@/db/enum';
import { calcTotalTimeBlockMinutes } from '@/lib/availability/timeBlockUtils';

import type {
  AvailabilityTimeBlockInput,
  CoverageSummary,
  RecommendationItem,
} from '../interface';

const toDate = (value: string): Date => new Date(value);

export const formatMinutesLabel = (minutes: number): string => {
  const safeMinutes = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(safeMinutes / 60);
  const rest = safeMinutes % 60;

  if (hours > 0 && rest > 0) {
    return `${hours}時間${rest}分`;
  }
  if (hours > 0) {
    return `${hours}時間`;
  }
  return `${rest}分`;
};

/** おすすめ候補に参加できる人数を、必須参加者と観戦者に分けて表示する。 */
export const formatCoverageLabel = ({
  coveredRequiredUsers,
  totalRequiredUsers,
  coveredSpectators,
  totalSpectators,
}: CoverageSummary): string => {
  const requiredLabel = `必須参加者 ${coveredRequiredUsers}/${totalRequiredUsers}`;
  return totalSpectators > 0
    ? `${requiredLabel}・${ParticipantTypes.SPECTATOR.shortLabel} ${coveredSpectators}/${totalSpectators}`
    : requiredLabel;
};

/** おすすめ候補の合計時間と、セットの場合は日程数を表示する。 */
export const formatCandidateSum = ({
  timeBlocks,
  totalMinutes,
}: Pick<RecommendationItem, 'timeBlocks' | 'totalMinutes'>): string => {
  const totalLabel = `合計 ${formatMinutesLabel(totalMinutes)}`;
  return timeBlocks.length > 1
    ? `${timeBlocks.length}件セット / ${totalLabel}`
    : totalLabel;
};

export const calcSelectedTimeBlocksTotalMinutes = (
  timeBlocks: AvailabilityTimeBlockInput[],
): number => calcTotalTimeBlockMinutes(timeBlocks);

export const getProgressStatus = (
  totalMinutes: number,
  minPlaytimeMinutes: number | null,
): 'neutral' | 'success' | 'warning' => {
  if (isNil(minPlaytimeMinutes)) {
    return 'neutral';
  }
  return totalMinutes >= minPlaytimeMinutes ? 'success' : 'warning';
};

export const formatTimeBlockDateTimeRange = (
  timeBlock: AvailabilityTimeBlockInput,
): {
  primary: string;
  secondary: string;
  dateLabel: string;
  timeLabel: string;
} => {
  const start = toDate(timeBlock.startAt);
  const end = toDate(timeBlock.endAt);
  const sameDay = format(start, 'yyyy/MM/dd') === format(end, 'yyyy/MM/dd');

  const dateLabel = format(start, 'M/d (E)', { locale: ja });
  const timeLabel = sameDay
    ? `${format(start, 'HH:mm')}〜${format(end, 'HH:mm')}`
    : `${format(start, 'HH:mm')}〜${format(end, 'M/d (E) HH:mm', { locale: ja })}`;
  const primary = `${dateLabel} ${timeLabel}`;

  const secondary = sameDay
    ? formatMinutesLabel(calcTotalTimeBlockMinutes([timeBlock]))
    : `日跨ぎ / ${formatMinutesLabel(calcTotalTimeBlockMinutes([timeBlock]))}`;

  return { primary, secondary, dateLabel, timeLabel };
};
