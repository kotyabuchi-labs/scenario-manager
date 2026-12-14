import { Suspense } from 'react';

import { SessionShell } from '../sessions/_components/SessionShell';
import { RecruitmentBrowseSkeleton } from './_components/RecruitmentBrowseSkeleton';
import { RecruitmentsBrowseRoute } from './RecruitmentsBrowseRoute';

import type { PropsWithChildren } from 'react';

export default function RecruitmentsLayout({ children }: PropsWithChildren) {
  return (
    <SessionShell
      basePath="/recruitments"
      list={
        <Suspense fallback={<RecruitmentBrowseSkeleton />}>
          <RecruitmentsBrowseRoute />
        </Suspense>
      }
    >
      {children}
    </SessionShell>
  );
}
