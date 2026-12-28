import { format, isSameDay } from 'date-fns';
import { ja } from 'date-fns/locale';
import { isNil } from 'ramda';

import { ParticipantTypes } from '@/db/enum';
import {
  calcTotalTimeBlockMinutes,
  formatMinutesLabel,
} from '@/lib/availability/timeBlockUtils';
import { parseTimestamp } from '@/lib/dateTime';
import { jst } from '@/lib/jst';

import type {
  AvailabilityTimeBlockInput,
  CoverageSummary,
  RecommendationItem,
} from '../interface';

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
  const start = parseTimestamp(timeBlock.startAt);
  const end = parseTimestamp(timeBlock.endAt);
  const sameDay = isSameDay(start, end, jst);

  const dateLabel = format(start, 'M/d (E)', { ...jst, locale: ja });
  const timeLabel = sameDay
    ? `${format(start, 'HH:mm', jst)}〜${format(end, 'HH:mm', jst)}`
    : `${format(start, 'HH:mm', jst)}〜${format(end, 'M/d (E) HH:mm', { ...jst, locale: ja })}`;
  const primary = `${dateLabel} ${timeLabel}`;

  const secondary = sameDay
    ? formatMinutesLabel(calcTotalTimeBlockMinutes([timeBlock]))
    : `日跨ぎ / ${formatMinutesLabel(calcTotalTimeBlockMinutes([timeBlock]))}`;

  return { primary, secondary, dateLabel, timeLabel };
};
