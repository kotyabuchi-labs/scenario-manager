import { startTransition, useMemo } from 'react';
import {
  useLocation,
  useRouter as useScreenRouter,
} from '@tanstack/react-router';

import { isMovedScreen } from '../movedScreens';
import { refreshScreen } from '../refreshScreen';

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
        const { pathname } = new URL(href, window.location.href);
        if (isMovedScreen(pathname))
          // 呼んだ操作の送信中の表示を、移り終わるまで保つ
          startTransition(() =>
            router.navigate({
              href,
              replace: isReplacing,
              resetScroll: scroll,
            }),
          );
        else if (isReplacing) window.location.replace(href);
        else window.location.assign(href);
      };
    return {
      push: move(false),
      replace: move(true),
      back: () => router.history.back(),
      refresh: refreshScreen,
    };
  }, [router]);
};

export const usePathname = () =>
  useLocation({ select: ({ pathname }) => pathname });

export const useSearchParams = () => {
  const search = useLocation({ select: ({ searchStr }) => searchStr });
  return useMemo(() => new URLSearchParams(search), [search]);
};
