import { preload } from 'react-dom';
import { isNil } from 'ramda';

import { getQueryClient } from '@/lib/queryClient';

import type {
  AnyRouteMatch,
  AnyRouter,
  ParsedLocation,
} from '@tanstack/react-router';
import type { ScreenInput } from '@/types/screenInput';
import type { PreparedPart } from './screens';
import type { RawSearch } from './shownLocation';

const isSameView = (left: AnyRouteMatch, right: AnyRouteMatch) =>
  left.routeId === right.routeId && left.pathname === right.pathname;

/**
 * 移った先で、読み込み中の表示（loading.spa.tsx）が新しく始まるか。
 * 出ているままの部品の中だけが替わるときは始まらないので、前の内容を残して待つ。
 */
const startsLoading = (
  router: AnyRouter,
  location: ParsedLocation<RawSearch>,
  loadingChildId: string | undefined,
) => {
  if (isNil(loadingChildId)) return false;
  const next = router
    .matchRoutes(location)
    .find(({ routeId }) => routeId === loadingChildId);
  return (
    !isNil(next) &&
    (isNil(router.state.resolvedLocation) ||
      !router.state.matches.some((shown) => isSameView(shown, next)))
  );
};

const runQueries = async (
  part: PreparedPart,
  input: ScreenInput,
  isHistoryMove: boolean,
) => {
  const client = getQueryClient();
  const queries = await part.loadQueries(input);
  await Promise.all(
    queries.map((query) => {
      // リンクで開いた画面は読み直し、「戻る」「進む」では前の内容を出す（Next.js と同じ）
      if (!isHistoryMove)
        client.removeQueries({
          queryKey: query.queryKey,
          exact: true,
          type: 'inactive',
        });
      // 失敗は、部品の中の useSuspenseQuery が投げる
      return client.prefetchQuery(query);
    }),
  );
};

/**
 * 最初に開く画面の一覧を、プログラムがそろう前から読み始める。
 * 画面の中の移動で先読みすると、一覧が取得済みのときに応答が使われずに残り、あとで取り直したときに古い応答が返る。
 */
const preloadInitialUrls = async (part: PreparedPart, input: ScreenInput) => {
  for (const url of await part.loadInitialUrls(input))
    preload(url, { as: 'fetch', crossOrigin: 'anonymous' });
};

type PrepareOptions = {
  router: AnyRouter;
  location: ParsedLocation<RawSearch>;
  params: ScreenInput['params'];
  isHistoryMove: boolean;
  /** いちばん近い読み込み中の表示の、すぐ下の段。無ければ、読み終わるまで前の画面を残す */
  loadingChildId: string | undefined;
};

/** 画面のプログラムと内容を読む。読み込み中の表示があるなら、待たずに画面を移す。 */
export const prepareScreen = async (
  part: PreparedPart,
  { router, location, params, isHistoryMove, loadingChildId }: PrepareOptions,
) => {
  const input = {
    params,
    searchParams: new URLSearchParams(location.search.raw),
  };
  const ready = Promise.all([
    part.loadComponent(),
    runQueries(part, input, isHistoryMove),
    isNil(router.state.resolvedLocation) && preloadInitialUrls(part, input),
    // プログラムを読めなかったときは、Component が投げる
  ]).catch(() => undefined);
  if (!startsLoading(router, location, loadingChildId)) await ready;
};
