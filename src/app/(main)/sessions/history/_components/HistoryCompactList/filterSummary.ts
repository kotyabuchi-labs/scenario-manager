import { ROLE_OPTIONS, STATUS_OPTIONS } from '../HistoryFilters/constants';

import type { HistoryOverview, HistorySortOption } from '../../../interface';
import type { HistoryFiltersValue } from '../HistoryFilters';

/** 縮めた一覧の見出しに出す絞り込み条件と並び順を組み立てる。 */
export const formatHistoryFilterSummary = (
  filters: HistoryFiltersValue,
  systems: HistoryOverview['facets']['systems'],
  sort: HistorySortOption,
) => {
  const roles = ROLE_OPTIONS.filter(({ value }) =>
    filters.roles.includes(value),
  )
    .map(({ label }) => label)
    .join('・');
  const statuses = STATUS_OPTIONS.filter(({ value }) =>
    filters.statuses.includes(value),
  )
    .map(({ label }) => label)
    .join('・');
  const defaultStatuses = STATUS_OPTIONS.map(({ label }) => label).join('と');
  const systemNames = [...new Set(filters.systems)]
    .map((id) => systems.find(({ systemId }) => systemId === id)?.name ?? id)
    .join('・');

  return [
    `${roles || 'すべての役割'}・${statuses || defaultStatuses}`,
    systemNames,
    sort === 'date_desc' ? '新しい順' : '古い順',
  ]
    .filter(Boolean)
    .join(' / ');
};
