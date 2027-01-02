import { useEffect, useState } from 'react';
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { isNil } from 'ramda';

import type { SearchResult } from '@/app/(main)/scenarios/interface';

/** 並べる件数。これより多く一致したら、一覧へ移る行を出す */
export const QUICK_SEARCH_LIMIT = 5;
/** 入力が止まってから検索を始めるまでの時間（ミリ秒） */
const DEBOUNCE_MS = 300;
const QUERY_KEY = ['scenarios', 'quick-search'];

type QuickSearchResult = Pick<SearchResult, 'scenarios' | 'totalCount'> & {
  /** この結果を検索した言葉 */
  name: string;
};

const fetchQuickSearch = async (
  name: string,
  signal: AbortSignal,
): Promise<QuickSearchResult> => {
  // 空に戻したら、前の言葉の結果を次の入力に持ち越さない
  if (name === '') return { name, scenarios: [], totalCount: 0 };
  const query = new URLSearchParams({
    q: name,
    sort: 'newest',
    limit: String(QUICK_SEARCH_LIMIT),
  });
  // biome-ignore lint/plugin: まだ Hono に移していない API（ほかの route.ts とまとめて移す）
  const response = await fetch(`/api/scenarios/search?${query}`, { signal });
  if (!response.ok) {
    throw new Error(`シナリオを検索できませんでした (${response.status})`);
  }
  const { scenarios, totalCount }: SearchResult = await response.json();
  return { name, scenarios, totalCount };
};

/** 入力が止まったら、その言葉を名前に含むシナリオを検索する。検索している間は、前の結果を返す。 */
export const useScenarioQuickSearch = (input: string) => {
  const name = input.trim();
  const [searchedName, setSearchedName] = useState(name);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (name === searchedName) return;
    // 前の言葉の検索が終わっていなければやめ、あとから届いても出さない
    queryClient.cancelQueries({ queryKey: QUERY_KEY });
    const timer = setTimeout(() => setSearchedName(name), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [name, searchedName, queryClient]);

  const { data, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: [...QUERY_KEY, searchedName],
    queryFn: ({ signal }) => fetchQuickSearch(searchedName, signal),
    placeholderData: keepPreviousData,
    // 途中でやめた言葉に戻したとき、検索し直す
    enabled: name === searchedName,
  });
  const retry = () => {
    refetch();
  };
  const isBlank = name === '';
  const result = isBlank || data?.name === '' ? undefined : data;
  const isCurrent = name === searchedName && !isPlaceholderData;
  const hasFailed = !isBlank && isError;

  return {
    result,
    /** 結果が、いまの入力のものか。検索を待っている間は false */
    isCurrent,
    hasFailed,
    isSearching: !isBlank && !hasFailed && !(isCurrent && !isNil(result)),
    retry,
  };
};
