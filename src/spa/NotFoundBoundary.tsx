import { CatchBoundary } from '@tanstack/react-router';
import NotFoundPage from 'next/dist/client/components/builtin/not-found';

import { usePathname } from './next/navigation';
import { NotFoundSignal } from './signals';
import { useTitleAnnouncement } from './titleAnnouncement';

import type { PropsWithChildren } from 'react';

const NotFoundScreen = () => {
  useTitleAnnouncement(usePathname());
  return <NotFoundPage />;
};

/** 画面が notFound() を呼んだら、外枠ごと Next.js と同じ 404 の画面に替える。 */
export const NotFoundBoundary = ({ children }: PropsWithChildren) => {
  const pathname = usePathname();
  return (
    <CatchBoundary
      getResetKey={() => pathname}
      errorComponent={({ error }) => {
        if (error instanceof NotFoundSignal) return <NotFoundScreen />;
        throw error;
      }}
    >
      {children}
    </CatchBoundary>
  );
};
