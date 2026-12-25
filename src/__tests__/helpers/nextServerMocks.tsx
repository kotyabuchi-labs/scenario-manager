import type * as NextLink from 'next/link';
import type { ComponentProps } from 'react';

type NavigationHandlers = {
  push: (href: string) => void;
  /** サーバーで描画し直す。取り直しを確かめない画面では省ける */
  refresh?: () => void;
  /** リンクを押したときの移動 */
  follow: (href: string) => void;
  revalidatePath: (path: string, type?: 'layout' | 'page') => void;
};

const unexpected = (name: string) => () => {
  throw new Error(`${name} の受け手がありません`);
};

let handlers: NavigationHandlers = {
  push: unexpected('router.push'),
  follow: unexpected('リンクの移動'),
  revalidatePath: unexpected('revalidatePath'),
};

/** 画面を描画する側が、画面の移動と、サーバーでの描画し直しを受け持つ。 */
export const handleNavigation = (next: NavigationHandlers) => {
  handlers = next;
};

const router = {
  push: (href: string) => handlers.push(href),
  refresh: () => handlers.refresh?.(),
};

/** `next/navigation` のうち、いまの URL（window.location）と画面の移動に関わる部分の代わり。 */
export const navigationMock = {
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => router,
};

/** `next/link` の代わり。本物のリンクを描き、押したときの移動だけを受け手に渡す。 */
export const createLinkMock = ({ default: Link }: typeof NextLink) => ({
  default: ({ onNavigate, onClick, ...props }: ComponentProps<typeof Link>) => (
    <Link
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        let isCancelled = false;
        onNavigate?.({
          preventDefault: () => {
            isCancelled = true;
          },
        });
        if (isCancelled) return;
        handlers.follow(event.currentTarget.getAttribute('href') ?? '');
      }}
    />
  ),
});

/** `next/cache` の代わり。 */
export const cacheMock = {
  revalidatePath: (...args: Parameters<NavigationHandlers['revalidatePath']>) =>
    handlers.revalidatePath(...args),
};
