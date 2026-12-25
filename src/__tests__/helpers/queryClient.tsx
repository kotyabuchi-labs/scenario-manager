import { QueryClientProvider } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { isNil } from 'ramda';

import { makeQueryClient } from '@/lib/queryClient';

import type { QueryClient } from '@tanstack/react-query';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';

/** テスト用の QueryClient。失敗をすぐ確かめるため再試行しない。 */
export const createTestQueryClient = () => makeQueryClient({ retry: false });

// 書き込み待ちの列はテストをまたいで残るので、マウント時に1回だけ空にする。
// NuqsTestingAdapter の既定の設定は描画のたびに空にするため、続けて打った文字が消えることがある。
// 同じ要素を使い回すと、親が描画し直しても再描画されない。
const resetUrlQueueOnMount = <NuqsTestingAdapter>{null}</NuqsTestingAdapter>;

type QueryTestWrapperOptions = { queryClient: QueryClient } & (
  | {
      useBrowserHistory?: false;
      /** 初期の URL のクエリ（例: `'?q=港町'`） */
      searchParams?: string;
      /** URL への書き込みを確かめるとき（`options.shallow` など）に渡す */
      onUrlUpdate?: OnUrlUpdateFunction;
    }
  | {
      /** テスト用の代わりではなく window.history を読み書きする */
      useBrowserHistory: true;
      searchParams?: never;
      onUrlUpdate?: never;
    }
);

/**
 * QueryClient と nuqs のテスト用アダプタでくるむ wrapper を作る。
 * `render(ui, { wrapper: createQueryTestWrapper({ queryClient }) })` の形で使う。
 */
export const createQueryTestWrapper = ({
  queryClient,
  searchParams,
  onUrlUpdate,
  useBrowserHistory = false,
}: QueryTestWrapperOptions) => {
  const QueryTestWrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {resetUrlQueueOnMount}
      {useBrowserHistory ? (
        <NuqsAdapter>{children}</NuqsAdapter>
      ) : (
        <NuqsTestingAdapter
          hasMemory
          resetUrlUpdateQueueOnMount={false}
          // exactOptionalPropertyTypes のため、渡された時だけ props に含める
          {...(isNil(searchParams) ? {} : { searchParams })}
          {...(isNil(onUrlUpdate) ? {} : { onUrlUpdate })}
        >
          {children}
        </NuqsTestingAdapter>
      )}
    </QueryClientProvider>
  );
  return QueryTestWrapper;
};
