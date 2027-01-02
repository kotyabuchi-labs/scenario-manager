import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';

import { makeQueryClient } from '../../src/lib/queryClient';

import type { QueryKey } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';

/** Story の parameters.queryData に書く、取得済みとして入れておく値（キーと値の組）。 */
type StoryQueryData = ReadonlyArray<readonly [QueryKey, unknown]>;

type StoryQueryProviderProps = PropsWithChildren<{
  initialData?: StoryQueryData;
}>;

/**
 * Story ごとに新しい QueryClient を渡し、別の Story の取得結果を持ち越さない。
 * initialData を渡すと、取得済みの値として入れてから描く（取得の口が無いヘッダーの部品など）。
 */
export const StoryQueryProvider = ({
  children,
  initialData = [],
}: StoryQueryProviderProps) => {
  const [queryClient] = useState(() => {
    const client = makeQueryClient({ retry: false });
    for (const [queryKey, data] of initialData) {
      client.setQueryData(queryKey, data);
    }
    return client;
  });

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

export type { StoryQueryData };
