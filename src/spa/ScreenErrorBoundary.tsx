import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { CatchBoundary, useRouter } from '@tanstack/react-router';

import { usePathname } from './next/navigation';
import { NotFoundSignal } from './signals';

import type { PropsWithChildren } from 'react';
import type { ScreenFolder } from './screens';

type ScreenErrorBoundaryProps = PropsWithChildren<{
  ErrorPage: NonNullable<ScreenFolder['ErrorPage']>;
}>;

/** 読み取りと描画の失敗を受ける。ほかの画面へ移ったら、失敗の表示をやめる。 */
export const ScreenErrorBoundary = ({
  ErrorPage,
  children,
}: ScreenErrorBoundaryProps) => {
  const queries = useQueryErrorResetBoundary();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <CatchBoundary
      getResetKey={() => pathname}
      errorComponent={({ error, reset }) => {
        // 見つからない画面は失敗ではないので、外の NotFoundBoundary に渡す
        if (error instanceof NotFoundSignal) throw error;
        return (
          <ErrorPage
            error={error}
            // 失敗したプログラムと読み取りを、もう一度読んでから描き直す
            retry={async () => {
              queries.reset();
              await router.invalidate();
              reset();
            }}
          />
        );
      }}
    >
      {children}
    </CatchBoundary>
  );
};
