import { isNil } from 'ramda';

import { ParticipantTypes, SessionPhases } from '@/db/enum';
import { groupByJstMonth } from '@/lib/groupByJstMonth';
import { toSessionSchedule } from '@/lib/sessionSchedule';

import type { PlayRecord } from './interface';

const MAX_FREQUENT_SYSTEMS = 3;

const getStartTime = (record: PlayRecord) =>
  isNil(record.startsAt)
    ? Number.NEGATIVE_INFINITY
    : Date.parse(record.startsAt);

/** 開催日時の降順に並べ、開催日時が無い記録は末尾に置く。 */
export const comparePlayRecordsByStart = (a: PlayRecord, b: PlayRecord) =>
  getStartTime(b) - getStartTime(a) ||
  a.gameSessionId.localeCompare(b.gameSessionId);

/** 完了セッションから GM・PL 回数とシステム別の上位件数を集計する。 */
export const getPlayStats = (records: readonly PlayRecord[]) => {
  let gmCount = 0;
  let plCount = 0;
  const systemCounts = new Map<string, number>();

  for (const record of records) {
    if (record.sessionPhase !== SessionPhases.COMPLETED.value) continue;
    if (record.role === ParticipantTypes.KEEPER.shortLabel) gmCount += 1;
    if (record.role === ParticipantTypes.PLAYER.shortLabel) plCount += 1;
    const systemName = record.scenario?.systemName;
    if (!isNil(systemName)) {
      systemCounts.set(systemName, (systemCounts.get(systemName) ?? 0) + 1);
    }
  }

  const frequentSystems = Array.from(systemCounts, ([name, count]) => ({
    name,
    count,
  }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ja'))
    .slice(0, MAX_FREQUENT_SYSTEMS);

  return { gmCount, plCount, frequentSystems };
};

/** 開催日時を日本標準時の年月でまとめ、新しい順に返す。 */
export const groupPlayRecordsByMonth = (records: readonly PlayRecord[]) =>
  groupByJstMonth(
    records.toSorted(comparePlayRecordsByStart),
    (record) => toSessionSchedule([], record.startsAt)[0]?.date,
  ).map(({ heading, items }) => ({ heading, records: items }));
