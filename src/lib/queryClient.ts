import {
  environmentManager,
  hashKey,
  QueryCache,
  QueryClient,
} from '@tanstack/react-query';

import { getAppLogger } from '@/lib/logger';

/** 取得した一覧をこの時間は新しいとみなし、詳細を行き来しても取り直さない */
const STALE_TIME_MS = 60_000;
/** 一時的な通信の失敗だけを救うため、再試行は1回にとどめる */
const RETRY_COUNT = 1;

type MakeQueryClientOptions = {
  /** テストと Storybook では失敗をすぐ確かめるため `false` を渡す */
  retry?: number | false;
};

/** アプリ共通の既定値で QueryClient を作る。 */
export const makeQueryClient = ({
  retry = RETRY_COUNT,
}: MakeQueryClientOptions = {}) =>
  new QueryClient({
    // 取得の失敗はクエリごとに書かず、ここでまとめて記録する（中断した取得は呼ばれない）
    queryCache: new QueryCache({
      onError: (error, query) => {
        getAppLogger(['app', 'query'])
          .error`取得に失敗しました: ${hashKey(query.queryKey)} ${error}`;
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        refetchOnWindowFocus: false,
        retry,
      },
    },
  });

let browserQueryClient: QueryClient | undefined;

/**
 * 使う QueryClient を返す。
 * サーバーでは要求ごとに新しく作り、ブラウザでは1つを使い回す
 * （初回描画が Suspense で中断しても、作り直してキャッシュを失わないようにする）。
 */
export const getQueryClient = () => {
  if (environmentManager.isServer()) return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
};
