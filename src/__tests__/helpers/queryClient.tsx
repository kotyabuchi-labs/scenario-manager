import { QueryClientProvider } from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { isNil } from 'ramda';

import { makeQueryClient } from '@/lib/queryClient';

import type { QueryClient } from '@tanstack/react-query';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';

/** テスト用の QueryClient。失敗をすぐ確かめるため再試行しない。 */
export const createTestQueryClient = () => makeQueryClient({ retry: false });

type QueryTestWrapperOptions = {
  queryClient: QueryClient;
  /** 初期の URL のクエリ（例: `'?q=港町'`） */
  searchParams?: string;
  /** URL への書き込みを確かめるとき（`options.shallow` など）に渡す */
  onUrlUpdate?: OnUrlUpdateFunction;
};

/**
 * QueryClient と nuqs のテスト用アダプタでくるむ wrapper を作る。
 * `render(ui, { wrapper: createQueryTestWrapper({ queryClient }) })` の形で使う。
 */
export const createQueryTestWrapper = ({
  queryClient,
  searchParams,
  onUrlUpdate,
}: QueryTestWrapperOptions) => {
  const QueryTestWrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter
        hasMemory
        // exactOptionalPropertyTypes のため、渡された時だけ props に含める
        {...(isNil(searchParams) ? {} : { searchParams })}
        {...(isNil(onUrlUpdate) ? {} : { onUrlUpdate })}
      >
        {children}
      </NuqsTestingAdapter>
    </QueryClientProvider>
  );
  return QueryTestWrapper;
};
