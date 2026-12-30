import {
  createLoader,
  createSearchParamsCache,
  createSerializer,
  type inferParserType,
  parseAsArrayOf,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from 'nuqs/server';
import { isNil, isNotNil, uniq } from 'ramda';

import type {
  ScenarioCategoryCounts,
  SearchParams,
  SearchRange,
  SortOption,
} from './interface';

// ソートオプションの定義
export const sortOptions = [
  'newest',
  'oldest',
  'playtime_asc',
  'playtime_desc',
] as const;

export const scenarioCategories = ['fav', 'played', 'unplayed'] as const;
export const EXCLUSION_PREFIX = '-';

export type ScenarioCategory = (typeof scenarioCategories)[number];

export const scenarioCategoryLabels = {
  fav: 'お気に入り',
  played: 'プレイ済み',
  unplayed: '未プレイ',
} satisfies Record<ScenarioCategory, string>;

// フィルターUI用パーサー（Client Component で useQueryStates に使用）
export const filterParsers = {
  systems: parseAsArrayOf(parseAsString, ',').withDefault([]),
  tags: parseAsArrayOf(parseAsString, ',').withDefault([]),
  minPlayer: parseAsInteger,
  maxPlayer: parseAsInteger,
  minPlaytime: parseAsInteger,
  maxPlaytime: parseAsInteger,
  q: parseAsString.withDefault(''),
  author: parseAsString.withDefault(''),
  is: parseAsStringLiteral(scenarioCategories),
  unmatched: parseAsArrayOf(parseAsString, ',').withDefault([]),
  notSystems: parseAsArrayOf(parseAsString).withDefault([]),
  notTags: parseAsArrayOf(parseAsString).withDefault([]),
  notAuthor: parseAsArrayOf(parseAsString).withDefault([]),
  notQ: parseAsArrayOf(parseAsString).withDefault([]),
  notIs: parseAsArrayOf(parseAsStringLiteral(scenarioCategories)).withDefault(
    [],
  ),
};

type FilterParams = inferParserType<typeof filterParsers>;

/** 条件をすべて解除したときの値。 */
export const DEFAULT_FILTER: FilterParams = {
  systems: [],
  tags: [],
  minPlayer: null,
  maxPlayer: null,
  minPlaytime: null,
  maxPlaytime: null,
  q: '',
  author: '',
  is: null,
  unmatched: [],
  notSystems: [],
  notTags: [],
  notAuthor: [],
  notQ: [],
  notIs: [],
};

// Server Component 用パーサー（filterParsers + sort）
export const searchParamsParsers = {
  ...filterParsers,
  sort: parseAsStringLiteral(sortOptions).withDefault('newest'),
};

// サーバーコンポーネント用のキャッシュ
export const searchParamsCache = createSearchParamsCache(searchParamsParsers);
export const loadSearchParams = createLoader(searchParamsParsers);
export const serializeSearchParams = createSerializer(searchParamsParsers);

/** 一覧 URL がブラウザーでエンコードされたときのクエリ部分を返す。 */
export const getEncodedListSearchQuery = (
  params: FilterParams & { sort?: SortOption },
) =>
  new URL(
    serializeSearchParams(params),
    'https://scenario-manager.invalid',
  ).search.slice(1);

const CATEGORY_LOGIN_SUBJECTS = {
  fav: 'お気に入り',
  played: 'プレイ記録',
  unplayed: 'プレイ記録',
} satisfies Record<ScenarioCategory, string>;

/** ログインしないと使えない分類を条件に含むときの、ログインの案内。含まなければ null */
export const getCategoryLoginMessage = (
  { is, notIs }: FilterParams,
  counts?: ScenarioCategoryCounts,
) => {
  if (isNil(counts)) return null;
  const subjects = [...(isNil(is) ? [] : [is]), ...notIs]
    .filter((category) => isNil(counts[category]))
    .map((category) => CATEGORY_LOGIN_SUBJECTS[category]);
  return subjects.length === 0
    ? null
    : `${uniq(subjects).join('や')}で絞り込むにはログインが必要です`;
};

/** 指定されなかった側は、制限なしとして端を持たせない。 */
const toRange = (min: number | null, max: number | null): SearchRange => ({
  ...(isNil(min) ? {} : { min }),
  ...(isNil(max) ? {} : { max }),
});

/** URLの確定条件をDB検索用に変換する。 */
export const toSearchParams = (
  parsed: FilterParams & {
    sort: SortOption;
  },
): SearchParams => {
  const params: SearchParams = {};

  if (parsed.systems.length > 0) {
    params.systemIds = parsed.systems;
  }

  if (parsed.tags.length > 0) {
    params.tagIds = parsed.tags;
  }

  if (isNotNil(parsed.minPlayer) || isNotNil(parsed.maxPlayer)) {
    params.playerCount = toRange(parsed.minPlayer, parsed.maxPlayer);
  }

  if (isNotNil(parsed.minPlaytime) || isNotNil(parsed.maxPlaytime)) {
    params.playtime = toRange(parsed.minPlaytime, parsed.maxPlaytime);
  }

  if (parsed.q !== '') {
    params.scenarioName = parsed.q;
  }

  if (parsed.author !== '') {
    params.authorName = parsed.author;
  }

  if (isNotNil(parsed.is)) {
    params.category = parsed.is;
  }

  if (parsed.unmatched.some((value) => !value.startsWith(EXCLUSION_PREFIX))) {
    params.hasUnmatched = true;
  }

  if (parsed.notSystems.length > 0)
    params.excludedSystemIds = parsed.notSystems;
  if (parsed.notTags.length > 0) params.excludedTagIds = parsed.notTags;
  if (parsed.notAuthor.length > 0)
    params.excludedAuthorNames = parsed.notAuthor;
  if (parsed.notQ.length > 0) params.excludedScenarioNames = parsed.notQ;
  if (parsed.notIs.length > 0) params.excludedCategories = parsed.notIs;

  return params;
};

export type { FilterParams };
