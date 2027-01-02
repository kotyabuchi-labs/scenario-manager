import { startTransition, useCallback } from 'react';
import { useRouter } from '@tanstack/react-router';
import {
  unstable_createAdapterProvider as createAdapterProvider,
  renderQueryString,
  type unstable_UseAdapterHook as UseAdapterHook,
} from 'nuqs/adapters/custom';

import { useSearchParams } from './next/navigation';

/**
 * 絞り込みの条件（nuqs）を、画面の移動と同じ仕組みで URL に書く。
 * nuqs に付いている TanStack Router 用のものは、条件を解釈し直して `1.0` を `1` に変えるので使わない。
 */
const useScreenAdapter: UseAdapterHook = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const updateUrl = useCallback(
    (
      search: URLSearchParams,
      { history, scroll }: { history: 'push' | 'replace'; scroll: boolean },
    ) => {
      const { pathname, hash } = window.location;
      startTransition(() =>
        router.navigate({
          href: `${pathname}${renderQueryString(search)}${hash}`,
          replace: history === 'replace',
          resetScroll: scroll,
        }),
      );
    },
    [router],
  );
  return { searchParams, updateUrl };
};

export const QueryStateAdapter = createAdapterProvider(useScreenAdapter);
