import { Suspense } from 'react';

import { SessionShell } from '../_components/SessionShell';
import { HistoryBrowseSkeleton } from './_components/HistoryBrowseSkeleton';
import { SessionHistoryRoute } from './SessionHistoryRoute';

import type { PropsWithChildren } from 'react';

export default function SessionHistoryLayout({ children }: PropsWithChildren) {
  return (
    <SessionShell
      basePath="/sessions/history"
      list={
        <Suspense fallback={<HistoryBrowseSkeleton />}>
          <SessionHistoryRoute />
        </Suspense>
      }
    >
      {children}
    </SessionShell>
  );
}
