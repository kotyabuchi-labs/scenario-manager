import { Suspense } from 'react';
import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import {
  type AnyRoute,
  CatchBoundary,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useChildMatches,
} from '@tanstack/react-router';
import { isEmpty, isNil } from 'ramda';

import { RouteAnnouncer } from './RouteAnnouncer';
import { toUrlSegment } from './screenPath';
import { readScreenFolders, type ScreenFolder } from './screens';

import { DevTools } from '@/app/_components/DevTools';
import { InteractionModalityTracker } from '@/app/_components/InteractionModalityTracker';
import { RouteError } from '@/components/blocks/RouteError';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { QueryProvider } from '@/components/providers/QueryProvider';

import type { PropsWithChildren } from 'react';

const DefaultErrorPage = ({ retry }: { retry: () => Promise<void> }) => (
  <RouteError message="画面を読み込めませんでした" onRetry={retry} />
);

type ErrorBoundaryProps = PropsWithChildren<{
  /** 変わったら、失敗の表示をやめて描き直す */
  resetKey: string;
  ErrorPage?: ScreenFolder['ErrorPage'];
}>;

/** 読み取りと描画の失敗を受ける。再試行は、失敗した読み取りを送り直してから描き直す。 */
const ErrorBoundary = ({
  resetKey,
  ErrorPage = DefaultErrorPage,
  children,
}: ErrorBoundaryProps) => {
  const queries = useQueryErrorResetBoundary();
  return (
    <CatchBoundary
      getResetKey={() => resetKey}
      errorComponent={({ error, reset }) => (
        <ErrorPage
          error={error}
          retry={async () => {
            queries.reset();
            reset();
          }}
        />
      )}
    >
      {children}
    </CatchBoundary>
  );
};

/** フォルダーの layout・error・loading を、Next.js と同じ順番（layout が外、loading が内）で重ねる。 */
const createFolderView = ({ Layout, ErrorPage, Loading }: ScreenFolder) => {
  const FolderView = () => {
    // 中の画面が替わったら、読み込み中と失敗の表示を新しく始める
    const child = useChildMatches({ select: ([match]) => match?.id ?? '' });
    const screen = isNil(Loading) ? (
      <Outlet />
    ) : (
      <Suspense key={child} fallback={<Loading />}>
        <Outlet />
      </Suspense>
    );
    const caught = isNil(ErrorPage) ? (
      screen
    ) : (
      <ErrorBoundary resetKey={child} ErrorPage={ErrorPage}>
        {screen}
      </ErrorBoundary>
    );
    return isNil(Layout) ? caught : <Layout>{caught}</Layout>;
  };
  return FolderView;
};

const rootRoute = createRootRoute({
  component: () => (
    <>
      <JotaiProvider>
        <QueryProvider>
          <SystemMessage />
          <ErrorBoundary resetKey="">
            <Suspense>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </QueryProvider>
      </JotaiProvider>
      <InteractionModalityTracker />
      <RouteAnnouncer />
      <DevTools />
    </>
  ),
});

/** フォルダーの並びから、画面の移動の一覧を作る。 */
const createRoutes = () => {
  const folders = readScreenFolders();
  const names = new Set(
    [...folders.keys()].flatMap((folder) => {
      const segments = folder.split('/');
      return segments.map((_, index) => segments.slice(0, index + 1).join('/'));
    }),
  );
  const childrenOf = (parent: string, parentRoute: AnyRoute): AnyRoute[] =>
    [...names]
      .filter(
        (name) =>
          name.slice(0, Math.max(name.lastIndexOf('/'), 0)) === parent &&
          !isEmpty(name),
      )
      .map((name) => {
        const segment = name.slice(name.lastIndexOf('/') + 1);
        const url = toUrlSegment(segment);
        const folder = folders.get(name) ?? {};
        const { Page } = folder;
        const parameter = url?.startsWith(':') ? url.slice(1) : null;
        const route: AnyRoute = createRoute({
          getParentRoute: () => parentRoute,
          ...(isNil(url) ? { id: segment } : { path: url.replace(':', '$') }),
          component: createFolderView(folder),
          // 別の詳細へ移ったら、Next.js と同じく前の詳細の状態を引き継がない
          remountDeps: ({ params }: { params: Record<string, string> }) =>
            isNil(parameter) ? null : params[parameter],
        });
        const page = isNil(Page)
          ? []
          : [
              createRoute({
                getParentRoute: () => route,
                path: '/',
                component: () => <Page />,
              }),
            ];
        return route.addChildren([...page, ...childrenOf(name, route)]);
      });
  return childrenOf('', rootRoute);
};

export const createScreenRouter = () =>
  createRouter({
    routeTree: rootRoute.addChildren(createRoutes()),
    scrollRestoration: true,
    // html の scroll-behavior: smooth に従うと、移った直後の画面が上へ流れて見える
    scrollRestorationBehavior: 'instant',
  });
