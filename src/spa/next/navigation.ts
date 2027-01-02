import { startTransition, useMemo } from 'react';
import {
  useMatches,
  useRouter as useScreenRouter,
} from '@tanstack/react-router';

import { isMovedScreen } from '../movedScreens';
import { refreshScreen } from '../refreshScreen';
import { toPathname, toSearchString } from '../shownLocation';
import { NotFoundSignal, RedirectSignal } from '../signals';

type NavigateOptions = { scroll?: boolean };

/**
 * next/navigation の代わり。Next.js を外すまで、移した画面と共通の部品は同じ import のまま使う（vite.config.ts で差し替える）。
 * まだ移していない画面へは、ページ全体を読み込んで移る。
 */
export const useRouter = () => {
  const router = useScreenRouter();
  return useMemo(() => {
    const move =
      (isReplacing: boolean) =>
      (href: string, { scroll = true }: NavigateOptions = {}) => {
        // `#…` や `?…` だけの行き先も、今の画面の URL から決める
        const url = new URL(href, window.location.href);
        if (
          url.origin === window.location.origin &&
          isMovedScreen(url.pathname)
        )
          // 呼んだ操作の送信中の表示を、移り終わるまで保つ
          startTransition(() =>
            router.navigate({
              href: `${url.pathname}${url.search}${url.hash}`,
              replace: isReplacing,
              resetScroll: scroll,
            }),
          );
        else if (isReplacing) window.location.replace(url);
        else window.location.assign(url);
      };
    return {
      push: move(false),
      replace: move(true),
      back: () => router.history.back(),
      refresh: refreshScreen,
    };
  }, [router]);
};

export const usePathname = () => useMatches({ select: toPathname });

export const useSearchParams = () => {
  const search = useMatches({ select: toSearchString });
  return useMemo(() => new URLSearchParams(search), [search]);
};

/** 描いている途中で呼ぶと、画面を「見つからない」画面に替える。 */
export const notFound = (): never => {
  throw new NotFoundSignal();
};

/** 描いている途中で呼ぶと、履歴に残さず別の画面へ移る。 */
export const redirect = (href: string): never => {
  throw new RedirectSignal(href);
};
