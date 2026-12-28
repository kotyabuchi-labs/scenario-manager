import { isNil } from 'ramda';

import { fromEpochMs, parseTimestamp } from '@/lib/dateTime';

const THIRTY_MINUTES_MS = 30 * 60 * 1000;

type TimeBlockLike = {
  startAt: string;
  endAt: string;
};

type NormalizeMode = 'floor' | 'ceil' | 'round';

const parseTime = (value: string): number => parseTimestamp(value).getTime();

export const THIRTY_MINUTES_MINUTES = 30;

export const hasThirtyMinuteBoundary = (value: string): boolean => {
  const time = parseTime(value);
  return Number.isFinite(time) && time % THIRTY_MINUTES_MS === 0;
};

export const normalizeToThirtyMinutes = (
  value: string,
  mode: NormalizeMode = 'round',
): string => {
  const time = parseTime(value);
  if (!Number.isFinite(time)) {
    throw new Error('Invalid datetime');
  }

  const divided = time / THIRTY_MINUTES_MS;
  const rounded =
    mode === 'floor'
      ? Math.floor(divided)
      : mode === 'ceil'
        ? Math.ceil(divided)
        : Math.round(divided);

  return fromEpochMs(rounded * THIRTY_MINUTES_MS).toISOString();
};

export const isSameTimeBlock = (a: TimeBlockLike, b: TimeBlockLike): boolean =>
  a.startAt === b.startAt && a.endAt === b.endAt;

/** 開始の順に並んだ2つの一覧が、同じ時間帯だけを持つか。 */
export const isSameTimeBlocks = (
  a: readonly TimeBlockLike[],
  b: readonly TimeBlockLike[],
): boolean =>
  a.length === b.length &&
  a.every((block, index) => {
    const other = b[index];
    return !isNil(other) && isSameTimeBlock(block, other);
  });

export const PAST_TIME_BLOCK_MESSAGE = '過ぎた時間帯は追加できません';

/**
 * 開始が今より前の時間帯を、新しく加えようとしているか。
 * 保存済みの時間帯は、過ぎたあとも残したまま保存し直せるように除く。
 */
export const hasNewPastTimeBlock = (
  timeBlocks: readonly TimeBlockLike[],
  savedTimeBlocks: readonly TimeBlockLike[],
): boolean => {
  const now = Date.now();
  return timeBlocks.some(
    (block) =>
      parseTime(block.startAt) < now &&
      !savedTimeBlocks.some(
        (saved) =>
          parseTime(saved.startAt) === parseTime(block.startAt) &&
          parseTime(saved.endAt) === parseTime(block.endAt),
      ),
  );
};

/** 終わっていない時間帯だけを返す。 */
export const getUpcomingTimeBlocks = <T extends TimeBlockLike>(
  timeBlocks: readonly T[],
): T[] => {
  const now = Date.now();
  return timeBlocks.filter((block) => parseTime(block.endAt) > now);
};

/**
 * これから使える部分だけを返す。
 * 途中まで過ぎた時間帯は、次の30分の区切りから始まるように縮める。
 */
export const clipToFutureTimeBlocks = <T extends TimeBlockLike>(
  timeBlocks: readonly T[],
): T[] => {
  const earliest = normalizeToThirtyMinutes(new Date().toISOString(), 'ceil');
  return timeBlocks
    .filter((block) => parseTime(block.endAt) > parseTime(earliest))
    .map((block) =>
      parseTime(block.startAt) < parseTime(earliest)
        ? { ...block, startAt: earliest }
        : block,
    );
};

export const isOverlappingTimeBlock = (
  a: TimeBlockLike,
  b: TimeBlockLike,
): boolean => {
  const aStart = parseTime(a.startAt);
  const aEnd = parseTime(a.endAt);
  const bStart = parseTime(b.startAt);
  const bEnd = parseTime(b.endAt);

  return aStart < bEnd && bStart < aEnd;
};

export const calcTimeBlockMinutes = (timeBlock: TimeBlockLike): number =>
  Math.max(
    0,
    (parseTime(timeBlock.endAt) - parseTime(timeBlock.startAt)) / (60 * 1000),
  );

export const calcTotalTimeBlockMinutes = (
  timeBlocks: TimeBlockLike[],
): number =>
  timeBlocks.reduce(
    (total, timeBlock) => total + calcTimeBlockMinutes(timeBlock),
    0,
  );

export const toggleExactTimeBlock = <T extends TimeBlockLike>(
  list: T[],
  timeBlock: T,
): T[] => {
  const found = list.some((item) => isSameTimeBlock(item, timeBlock));
  if (found) {
    return list.filter((item) => !isSameTimeBlock(item, timeBlock));
  }
  return [...list, timeBlock];
};

export const calcGapMinutes = (a: TimeBlockLike, b: TimeBlockLike): number => {
  const aEnd = parseTime(a.endAt);
  const bStart = parseTime(b.startAt);
  return Math.max(0, (bStart - aEnd) / (60 * 1000));
};

export const sortTimeBlocksByStart = <T extends TimeBlockLike>(
  timeBlocks: T[],
): T[] =>
  [...timeBlocks].sort(
    (a, b) =>
      parseTime(a.startAt) - parseTime(b.startAt) ||
      parseTime(a.endAt) - parseTime(b.endAt),
  );

/** 分を「1時間30分」「2時間」「30分」の形で表す。負の値は0分、小数は切り捨てる。 */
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
