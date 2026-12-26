import { PUBLIC_SEARCH_PHASES } from '@/app/(main)/sessions/publicSearchPhases';
import { SessionPhases } from '@/db/enum';

import type { ScenarioSystem } from '@/app/(main)/sessions/interface';
import type { SearchFormValues } from './schema';

type SystemOption = Pick<ScenarioSystem, 'systemId' | 'name'>;

/** フォローしている人が主催する募集に絞る条件の名前。 */
export const FOLLOWING_LABEL = 'フォロー中の主催者';

export type RecruitmentFilterChip = {
  key: 'q' | 'phases' | 'following' | 'date' | `system:${string}`;
  label: string;
};

/** 一覧の見出しに表示する、適用中の募集条件を返す。 */
export const getRecruitmentFilterChips = (
  {
    systems: selectedSystems,
    phases,
    following,
    dateFrom,
    dateTo,
    q,
  }: SearchFormValues,
  systems: readonly SystemOption[],
): RecruitmentFilterChip[] => {
  const chips: RecruitmentFilterChip[] = [];
  if (q !== '') chips.push({ key: 'q', label: q });

  const [selectedPhase] = phases;
  if (!PUBLIC_SEARCH_PHASES.every((phase) => phases.includes(phase))) {
    chips.push({
      key: 'phases',
      label: selectedPhase
        ? SessionPhases[selectedPhase].label
        : '状態の選択なし',
    });
  }

  if (following) chips.push({ key: 'following', label: FOLLOWING_LABEL });

  for (const systemId of new Set(selectedSystems)) {
    chips.push({
      key: `system:${systemId}`,
      label:
        systems.find((system) => system.systemId === systemId)?.name ??
        systemId,
    });
  }

  if (dateFrom || dateTo) {
    const from = dateFrom ? `${dateFrom}から` : '';
    const to = dateTo ? `${dateTo}まで` : '';
    chips.push({ key: 'date', label: from + to });
  }
  return chips;
};

/** 指定されたチップの条件を解除する。開催日の上下限は一緒に解除する。 */
export const removeChip = (
  values: SearchFormValues,
  chip: RecruitmentFilterChip,
): SearchFormValues => {
  switch (chip.key) {
    case 'q':
      return { ...values, q: '' };
    case 'phases':
      return { ...values, phases: [...PUBLIC_SEARCH_PHASES] };
    case 'following':
      return { ...values, following: false };
    case 'date':
      return { ...values, dateFrom: '', dateTo: '' };
    default:
      return {
        ...values,
        systems: values.systems.filter(
          (systemId) => `system:${systemId}` !== chip.key,
        ),
      };
  }
};
