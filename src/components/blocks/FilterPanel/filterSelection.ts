import { isNotNil } from 'ramda';

import type { FilterParams } from '@/app/(main)/scenarios/searchParams';
import type { FilterOptionGroup, FilterOptionState } from './interface';

const exclusionKeys = {
  systems: 'notSystems',
  tags: 'notTags',
} as const;

/** 含む・除外の両方を一度に更新し、同じIDが両方に入らないようにする。 */
export const getFilterOptionPatch = (
  params: FilterParams,
  group: FilterOptionGroup,
  id: string,
  state: FilterOptionState,
) => {
  const excludedKey = exclusionKeys[group];
  const included = params[group].filter((value) => value !== id);
  const excluded = params[excludedKey].filter((value) => value !== id);
  return {
    [group]: state === 'include' ? [...included, id] : included,
    [excludedKey]: state === 'exclude' ? [...excluded, id] : excluded,
  };
};

/** パネルの適用数を数える。検索欄の肯定キーワードは従来どおり件数に含めない。 */
export const countActiveFilters = (params: FilterParams) =>
  params.systems.length +
  params.tags.length +
  params.notSystems.length +
  params.notTags.length +
  params.notQ.length +
  params.notAuthor.length +
  params.notIs.length +
  Number(isNotNil(params.minPlayer) || isNotNil(params.maxPlayer)) +
  Number(isNotNil(params.minPlaytime) || isNotNil(params.maxPlaytime)) +
  Number(isNotNil(params.is)) +
  Number(params.author !== '');
