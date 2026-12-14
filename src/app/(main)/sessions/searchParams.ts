import {
  createParser,
  createSearchParamsCache,
  createSerializer,
  type inferParserType,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsString,
  parseAsStringLiteral,
} from 'nuqs/server';

import { PUBLIC_SEARCH_PHASES } from './publicSearchPhases';
import { UPCOMING_GROUPS } from './upcomingGroups';

import type {
  HistorySortOption,
  PublicSearchParams,
  PublicSortOption,
  RoleFilterValue,
  StatusFilterValue,
  TabType,
  UpcomingSortOption,
} from './interface';
import type { PublicSearchPhase } from './publicSearchPhases';

// タブオプション
const tabOptions = ['upcoming', 'history', 'public'] as const;

// 公開卓ソートオプション
const publicSortOptions = ['date_asc', 'created_desc', 'seats_desc'] as const;

// 参加予定ソートオプション
const upcomingSortOptions = ['date_asc', 'created_desc'] as const;

// 履歴ソートオプション
const historySortOptions = ['date_desc', 'date_asc'] as const;

export const DEFAULT_PUBLIC_PHASES: PublicSearchPhase[] = [
  ...PUBLIC_SEARCH_PHASES,
];

const phaseArrayParser = parseAsArrayOf(
  parseAsStringLiteral(PUBLIC_SEARCH_PHASES),
);

const publicPhasesParser = createParser({
  parse: (value) => {
    if (value === '') return [];
    const phases = phaseArrayParser.parse(value);
    // 旧状態だけの URL は既定値に戻し、明示的な未選択と区別する。
    return phases?.length ? phases : null;
  },
  serialize: phaseArrayParser.serialize,
  eq: phaseArrayParser.eq,
}).withDefault(DEFAULT_PUBLIC_PHASES);

// 検索パラメータのパーサー定義
export const publicSearchParamsParsers = {
  systems: parseAsArrayOf(parseAsString, ',').withDefault([]),
  phases: publicPhasesParser,
  dateFrom: parseAsString,
  dateTo: parseAsString,
  q: parseAsString.withDefault(''),
  publicSort: parseAsStringLiteral(publicSortOptions).withDefault('date_asc'),
};

export const serializePublicSearchParams = createSerializer(
  publicSearchParamsParsers,
);

export const upcomingSearchParamsParsers = {
  upcomingSort:
    parseAsStringLiteral(upcomingSortOptions).withDefault('date_asc'),
  view: parseAsStringLiteral(['list', 'calendar'] as const).withDefault('list'),
  month: parseAsString,
  day: parseAsString,
  availability: parseAsBoolean.withDefault(false).withOptions({
    history: 'replace',
  }),
  group: parseAsStringLiteral(UPCOMING_GROUPS).withDefault('all'),
};

export const serializeUpcomingSearchParams = createSerializer(
  upcomingSearchParamsParsers,
);

export const historySearchParamsParsers = {
  roles: parseAsArrayOf(parseAsString, ',').withDefault([]),
  statuses: parseAsArrayOf(parseAsString, ',').withDefault([]),
  historySystems: parseAsArrayOf(parseAsString, ',').withDefault([]),
  historySort:
    parseAsStringLiteral(historySortOptions).withDefault('date_desc'),
};

// 旧URLと既存呼び出しの互換性を維持する
export const searchParamsParsers = {
  tab: parseAsStringLiteral(tabOptions).withDefault('public'),
  ...publicSearchParamsParsers,
  ...upcomingSearchParamsParsers,
  ...historySearchParamsParsers,
};

// サーバーコンポーネント用のキャッシュ
export const searchParamsCache = createSearchParamsCache(searchParamsParsers);

// URLパラメータから PublicSearchParams 型に変換
export const toPublicSearchParams = (
  parsed: Omit<inferParserType<typeof publicSearchParamsParsers>, 'publicSort'>,
): PublicSearchParams => {
  const params: PublicSearchParams = { phases: parsed.phases };

  if (parsed.systems.length > 0) {
    params.systemIds = parsed.systems;
  }

  const parseDate = (value: string | null): Date | undefined => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
      ? date
      : undefined;
  };
  const dateFrom = parseDate(parsed.dateFrom);
  const dateTo = parseDate(parsed.dateTo);
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo && (!dateFrom || dateTo >= dateFrom)) params.dateTo = dateTo;

  if (parsed.q !== '') {
    params.scenarioName = parsed.q;
  }

  return params;
};

export type {
  TabType,
  PublicSortOption,
  UpcomingSortOption,
  HistorySortOption,
  RoleFilterValue,
  StatusFilterValue,
};
