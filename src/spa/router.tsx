import { Suspense } from 'react';
import {
  type AnyRoute,
  type AnyRouter,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  type ParsedLocation,
  type RouterHistory,
  useChildMatches,
} from '@tanstack/react-router';
import { isNil } from 'ramda';

import { NotFoundBoundary } from './NotFoundBoundary';
import { prepareScreen } from './prepareScreen';
import { QueryStateAdapter } from './QueryStateAdapter';
import { RouteAnnouncer } from './RouteAnnouncer';
import { ScreenErrorBoundary } from './ScreenErrorBoundary';
import { toUrlSegment } from './screenPath';
import {
  type PreparedPart,
  readScreenFolders,
  type ScreenFolder,
} from './screens';
import { type RawSearch, rawSearch } from './shownLocation';

import { DevTools } from '@/app/_components/DevTools';
import { InteractionModalityTracker } from '@/app/_components/InteractionModalityTracker';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { QueryProvider } from '@/components/providers/QueryProvider';

import type { ScreenInput } from '@/types/screenInput';

/** 404 の表示を受け持つ段。Next.js と同じく、いちばん外の (main) などの外枠だけを残し、その中を丸ごと替える。 */
const catchesNotFound = (name: string) =>
  name.startsWith('(') && !name.includes('/');

/** フォルダーの layout・error・loading を、Next.js と同じ順番（layout が外、loading が内）で重ねる。 */
const createFolderView = (
  name: string,
  { layout, ErrorPage, Loading }: ScreenFolder,
) => {
  const Layout = layout?.Component;
  const FolderView = () => {
    // 中の画面が替わったら、読み込み中の表示を新しく始める
    const child = useChildMatches({
      select: ([match]) => `${match?.routeId} ${match?.pathname}`,
    });
    const outlet = catchesNotFound(name) ? (
      <NotFoundBoundary>
        <Outlet />
      </NotFoundBoundary>
    ) : (
      <Outlet />
    );
    const screen = isNil(Loading) ? (
      outlet
    ) : (
      <Suspense key={child} fallback={<Loading />}>
        {outlet}
      </Suspense>
    );
    const caught = isNil(ErrorPage) ? (
      screen
    ) : (
      <ScreenErrorBoundary ErrorPage={ErrorPage}>{screen}</ScreenErrorBoundary>
    );
    return isNil(Layout) ? caught : <Layout>{caught}</Layout>;
  };
  return FolderView;
};

type Folders = ReadonlyMap<string, ScreenFolder>;
type WithLoader = (
  part: PreparedPart | undefined,
  /** いちばん近い読み込み中の表示の、すぐ下の段 */
  getLoadingChildId: () => string | undefined,
) => {
  loader?: (context: {
    location: ParsedLocation<RawSearch>;
    params: ScreenInput['params'];
  }) => Promise<void>;
};

/** フォルダーの並びから、画面の移動の一覧を作る。 */
const createRoutes = (
  folders: Folders,
  rootRoute: AnyRoute,
  withLoader: WithLoader,
) => {
  const names = new Set(
    [...folders.keys()]
      .filter((folder) => folder !== '')
      .flatMap((folder) => {
        const segments = folder.split('/');
        return segments.map((_, index) =>
          segments.slice(0, index + 1).join('/'),
        );
      }),
  );

  const createChildren = (
    name: string,
    parent: AnyRoute,
    getLoadingChildId: () => string | undefined,
  ): AnyRoute[] => {
    const { page, Loading } = folders.get(name) ?? {};
    const childLoadingId = (getChild: () => AnyRoute) =>
      isNil(Loading) ? getLoadingChildId : () => getChild().id;
    const children = [...names]
      .filter(
        (child) => child.slice(0, Math.max(child.lastIndexOf('/'), 0)) === name,
      )
      .map((child) => createFolderRoute(child, parent, childLoadingId));
    if (isNil(page)) return children;
    const pageRoute: AnyRoute = createRoute({
      getParentRoute: () => parent,
      path: '/',
      component: () => <page.Component />,
      loaderDeps: ({ search }) => search,
      ...withLoader(
        page,
        childLoadingId(() => pageRoute),
      ),
    });
    return [pageRoute, ...children];
  };

  const createFolderRoute = (
    name: string,
    parent: AnyRoute,
    childLoadingId: (getChild: () => AnyRoute) => () => string | undefined,
  ): AnyRoute => {
    const segment = name.slice(name.lastIndexOf('/') + 1);
    const url = toUrlSegment(segment);
    const folder = folders.get(name) ?? {};
    const parameter = url?.startsWith(':') ? url.slice(1) : null;
    const getLoadingChildId = childLoadingId(() => route);
    const route: AnyRoute = createRoute({
      getParentRoute: () => parent,
      ...(isNil(url) ? { id: segment } : { path: url.replace(':', '$') }),
      component: createFolderView(name, folder),
      ...withLoader(folder.layout, getLoadingChildId),
      // 別の詳細へ移ったら、Next.js と同じく前の詳細の状態を引き継がない
      remountDeps: ({ params }: { params: Record<string, string> }) =>
        isNil(parameter) ? null : params[parameter],
    });
    return route.addChildren(createChildren(name, route, getLoadingChildId));
  };
  return createChildren('', rootRoute, () => undefined);
};

export const createScreenRouter = (folders: Folders = readScreenFolders()) => {
  const RootView = createFolderView('', folders.get('') ?? {});
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <JotaiProvider>
          <QueryProvider>
            <QueryStateAdapter>
              <SystemMessage />
              <RootView />
              <RouteAnnouncer />
            </QueryStateAdapter>
          </QueryProvider>
        </JotaiProvider>
        <InteractionModalityTracker />
        <DevTools />
      </>
    ),
  });
  let isHistoryMove = false;
  const withLoader: WithLoader = (part, getLoadingChildId) =>
    isNil(part)
      ? {}
      : {
          loader: ({ location, params }) =>
            prepareScreen(part, {
              router,
              location,
              params,
              isHistoryMove,
              loadingChildId: getLoadingChildId(),
            }),
        };
  const router: AnyRouter = createRouter({
    routeTree: rootRoute.addChildren(
      createRoutes(folders, rootRoute, withLoader),
    ),
    ...rawSearch,
    // 内容を使い回すかどうかは、読み取りの側（screenQuery）が決める
    defaultStaleReloadMode: 'blocking',
    scrollRestoration: true,
    // html の scroll-behavior: smooth に従うと、移った直後の画面が上へ流れて見える
    scrollRestorationBehavior: 'instant',
  });
  const { history }: { history: RouterHistory } = router;
  history.subscribe(({ action }) => {
    isHistoryMove = action.type !== 'PUSH' && action.type !== 'REPLACE';
  });
  return router;
};
