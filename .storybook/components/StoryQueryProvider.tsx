import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';

import { makeQueryClient } from '../../src/lib/queryClient';

import type { ReactNode } from 'react';

type StoryQueryProviderProps = {
  children: ReactNode;
};

/** Story ごとに新しい QueryClient を渡し、別の Story の取得結果を持ち越さない。 */
export const StoryQueryProvider = ({ children }: StoryQueryProviderProps) => {
  const [queryClient] = useState(() => makeQueryClient({ retry: false }));

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};
