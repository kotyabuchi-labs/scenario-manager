import { useMemo } from 'react';
import {
  notFound as routerNotFound,
  useLocation,
  useRouter as useTanStackRouter,
} from '@tanstack/react-router';

/** next/navigation のうち、この2画面と外枠が使うものだけを TanStack Router で置き換える */
export const useRouter = () => {
  const router = useTanStackRouter();
  return useMemo(
    () => ({
      push: (href: string, options?: { scroll?: boolean }) =>
        void router.navigate({ href, resetScroll: options?.scroll ?? true }),
      replace: (href: string, options?: { scroll?: boolean }) =>
        void router.navigate({
          href,
          replace: true,
          resetScroll: options?.scroll ?? true,
        }),
      back: () => router.history.back(),
      forward: () => router.history.forward(),
      // 呼ぶ側の startTransition が、取り直しの終わりまで待てるように返す
      refresh: () => router.invalidate(),
      prefetch: () => undefined,
    }),
    [router],
  );
};

export const usePathname = () => useLocation({ select: (l) => l.pathname });

export const useSearchParams = () => {
  const search = useLocation({ select: (l) => l.searchStr });
  return useMemo(() => new URLSearchParams(search), [search]);
};

export const notFound = (): never => {
  throw routerNotFound();
};

/** redirect() が画面を移す合図として投げるもの */
export class RedirectSignal extends Error {
  constructor(readonly href: string) {
    super(`redirect: ${href}`);
  }
}
export const redirect = (href: string): never => {
  throw new RedirectSignal(href);
};
export const unstable_rethrow = (error: unknown) => {
  if (error instanceof RedirectSignal) throw error;
};
