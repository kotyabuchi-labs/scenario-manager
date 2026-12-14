import { Suspense } from 'react';

import { FeedbackBrowseSkeleton } from './_components/FeedbackBrowseSkeleton';
import { FeedbackShell } from './_components/FeedbackShell';
import { FeedbackBrowseRoute } from './FeedbackBrowseRoute';

import type { PropsWithChildren } from 'react';

export default function FeedbackLayout({ children }: PropsWithChildren) {
  return (
    <FeedbackShell
      list={
        <Suspense fallback={<FeedbackBrowseSkeleton />}>
          <FeedbackBrowseRoute />
        </Suspense>
      }
    >
      {children}
    </FeedbackShell>
  );
}
