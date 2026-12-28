import { FOLLOWING_LABEL } from '../RecruitmentFilters/activeFilters';

import { PUBLIC_SEARCH_PHASES } from '@/app/(main)/sessions/publicSearchPhases';
import { toPublicSearchParams } from '@/app/(main)/sessions/searchParams';
import { SessionPhases } from '@/db/enum';

import type {
  PublicSortOption,
  ScenarioSystem,
} from '@/app/(main)/sessions/interface';
import type { SearchFormValues } from '../RecruitmentFilters/schema';

export const RECRUITMENT_SORT_LABELS = {
  date_asc: '開催日順',
  created_desc: '新着順',
  seats_desc: '残り席順',
} satisfies Record<PublicSortOption, string>;

const dateFormatter = new Intl.DateTimeFormat('ja-JP', {
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

/** 募集の縮めた一覧に表示する検索条件と並び順を要約する。 */
export const formatFilterSummary = (
  values: SearchFormValues,
  systems: readonly Pick<ScenarioSystem, 'systemId' | 'name'>[],
  sort: PublicSortOption,
) => {
  const phases = PUBLIC_SEARCH_PHASES.filter((phase) =>
    values.phases.includes(phase),
  )
    .map((phase) => SessionPhases[phase].label)
    .join('・');
  const systemNames = [...new Set(values.systems)]
    .map((id) => systems.find((system) => system.systemId === id)?.name ?? id)
    .join('・');
  const { dateFrom, dateTo } = toPublicSearchParams({
    ...values,
    dateFrom: values.dateFrom ?? null,
    dateTo: values.dateTo ?? null,
  });
  const from = dateFrom ? `${dateFormatter.format(dateFrom)}から` : '';
  const to = dateTo ? `${dateFormatter.format(dateTo)}まで` : '';

  return [
    phases || '状態の選択なし',
    values.q,
    values.following ? FOLLOWING_LABEL : '',
    systemNames,
    from + to,
    RECRUITMENT_SORT_LABELS[sort],
  ]
    .filter(Boolean)
    .join(' / ');
};
