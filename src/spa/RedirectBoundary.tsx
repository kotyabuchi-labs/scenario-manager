import { type PropsWithChildren, useEffect } from 'react';
import { CatchBoundary } from '@tanstack/react-router';

import { usePathname, useRouter } from './next/navigation';
import { RedirectSignal } from './signals';

const Redirect = ({ href }: Pick<RedirectSignal, 'href'>) => {
  const router = useRouter();
  useEffect(() => router.replace(href), [router, href]);
  return null;
};

/** 画面が redirect() を呼んだら、外枠を残したまま、履歴に残さず行き先へ移る。 */
export const RedirectBoundary = ({ children }: PropsWithChildren) => {
  const pathname = usePathname();
  return (
    <CatchBoundary
      getResetKey={() => pathname}
      errorComponent={({ error }) => {
        if (error instanceof RedirectSignal)
          return <Redirect href={error.href} />;
        throw error;
      }}
    >
      {children}
    </CatchBoundary>
  );
};
