'use client';

import { QueryClientProvider } from '@tanstack/react-query';

import { getQueryClient } from '@/lib/queryClient';

import type { ReactNode } from 'react';

type QueryProviderProps = {
  children: ReactNode;
};

export const QueryProvider = ({ children }: QueryProviderProps) => {
  // useState で持つと、上に Suspense の境界が無い初回描画の中断で作り直されるため、
  // ブラウザでは1つを使い回す getQueryClient から受け取る
  const queryClient = getQueryClient();

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};
