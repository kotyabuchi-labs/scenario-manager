import { isNil } from 'ramda';

import { ParticipantTypes, SessionPhases } from '@/db/enum';
import { calcTotalTimeBlockMinutes } from '@/lib/availability/timeBlockUtils';
import { toSessionSchedule } from '@/lib/sessionSchedule';

import type {
  HistoryEntry,
  HistoryOverview,
  HistoryOverviewSessionDetails,
  RoleFilterValue,
} from './interface';

const roleFilters = {
  [ParticipantTypes.KEEPER.value]: 'keeper',
  [ParticipantTypes.PLAYER.value]: 'player',
  [ParticipantTypes.SPECTATOR.value]: 'spectator',
} satisfies Record<Exclude<HistoryEntry['role'], 'host'>, RoleFilterValue>;

/** 履歴全体の絞り込み件数と、日本時間の開催日で今年のまとめを集計する。 */
export const aggregateHistoryOverview = (
  entries: readonly HistoryEntry[],
  details: ReadonlyMap<HistoryEntry['id'], HistoryOverviewSessionDetails>,
  userId: string,
  today: string,
): HistoryOverview => {
  const [year] = today.split('-');
  const roles = { keeper: 0, player: 0, spectator: 0 };
  const statuses = { completed: 0, cancelled: 0 };
  const systems = new Map<
    string,
    HistoryOverview['facets']['systems'][number]
  >();
  const companions = new Set<string>();
  let sessionCount = 0;
  let keeperCount = 0;
  let playMinutes = 0;

  for (const entry of entries) {
    const { id, role, phase, systemId, systemName, scheduleDate, keeperId } =
      entry;
    if (role !== 'host') roles[roleFilters[role]]++;
    if (!isNil(systemId) && !isNil(systemName)) {
      const count = (systems.get(systemId)?.count ?? 0) + 1;
      systems.set(systemId, { systemId, name: systemName, count });
    }
    if (phase === SessionPhases.CANCELLED.value) {
      statuses.cancelled++;
      continue;
    }
    if (phase !== SessionPhases.COMPLETED.value) continue;
    statuses.completed++;
    if (role === 'host') continue;

    const sessionDetails = details.get(id);
    const blocks = sessionDetails?.blocks ?? [];
    const date = toSessionSchedule(blocks, scheduleDate)[0]?.date;
    if (isNil(date) || !date.startsWith(`${year}-`)) continue;

    sessionCount++;
    if (role === ParticipantTypes.KEEPER.value) keeperCount++;
    playMinutes += calcTotalTimeBlockMinutes(blocks);
    if (!isNil(keeperId)) companions.add(keeperId);
    for (const companionId of sessionDetails?.confirmedUserIds ?? []) {
      companions.add(companionId);
    }
  }

  companions.delete(userId);
  return {
    year: Number(year),
    summary: {
      sessionCount,
      keeperCount,
      playMinutes,
      companionCount: companions.size,
    },
    facets: {
      roles,
      statuses,
      systems: [...systems.values()].sort(
        (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ja'),
      ),
    },
  };
};
