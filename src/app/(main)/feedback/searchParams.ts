import {
  createLoader,
  createParser,
  createSerializer,
  type inferParserType,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsString,
  parseAsStringLiteral,
} from 'nuqs/server';

import { extractValues, FeedbackCategories, FeedbackStatuses } from '@/db/enum';

import type { Enums } from '@/db/types';

const sortOptions = ['votes', 'newest', 'comments'] as const;

export const ALL_STATUSES = extractValues(FeedbackStatuses);

/** 初期表示は対応が続いている投稿に絞る。 */
export const DEFAULT_STATUSES: Enums<'feedback_status'>[] = [
  'NEW',
  'TRIAGED',
  'PLANNED',
  'IN_PROGRESS',
];

const statusArrayParser = parseAsArrayOf(parseAsStringLiteral(ALL_STATUSES));

const statusesParser = createParser({
  parse: (value) => {
    if (value === '') return [];
    const statuses = statusArrayParser.parse(value);
    return statuses?.length
      ? ALL_STATUSES.filter((status) => statuses.includes(status))
      : null;
  },
  serialize: statusArrayParser.serialize,
  eq: statusArrayParser.eq,
}).withDefault(DEFAULT_STATUSES);

const filterParsers = {
  category: parseAsStringLiteral([
    '',
    ...extractValues(FeedbackCategories),
  ]).withDefault(''),
  q: parseAsString.withDefault(''),
  mine: parseAsBoolean.withDefault(false),
  statuses: statusesParser,
};

type FilterParams = inferParserType<typeof filterParsers>;

export const searchParamsParsers = {
  ...filterParsers,
  sort: parseAsStringLiteral(sortOptions).withDefault('votes'),
};

export const loadFeedbackSearchParams = createLoader(searchParamsParsers);
export const serializeFeedbackSearchParams =
  createSerializer(searchParamsParsers);

export const DEFAULT_FEEDBACK_FILTERS: FilterParams = {
  category: filterParsers.category.defaultValue,
  q: filterParsers.q.defaultValue,
  mine: filterParsers.mine.defaultValue,
  statuses: DEFAULT_STATUSES,
};

/** 既定値と異なる絞り込み条件の数を返す。 */
export const getActiveFeedbackFilterCount = ({
  category,
  q,
  mine,
  statuses,
}: FilterParams) =>
  Number(category !== DEFAULT_FEEDBACK_FILTERS.category) +
  Number(q.trim() !== DEFAULT_FEEDBACK_FILTERS.q) +
  Number(mine !== DEFAULT_FEEDBACK_FILTERS.mine) +
  Number(
    statuses.length !== DEFAULT_STATUSES.length ||
      DEFAULT_STATUSES.some((status) => !statuses.includes(status)),
  );

export type { FilterParams };
