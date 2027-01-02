import { Suspense, useEffect } from 'react';
import { preload } from 'react-dom';
import { queryOptions } from '@tanstack/react-query';
import {
  createRootRoute,
  createRoute,
  createRouter,
  type ErrorComponentProps,
  HeadContent,
  lazyRouteComponent,
  Outlet,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import { NuqsAdapter } from 'nuqs/adapters/tanstack-router';

import { getScenarioMasters, getViewer } from './api';
import { setRefreshScreen } from './callAction';
import { NotFound } from './NotFound';
import {
  loadScenarioDetail,
  refreshScenarioDetails,
} from './scenarioDetailQuery';
import { RedirectSignal } from './shims/navigation';

import { InteractionModalityTracker } from '@/app/_components/InteractionModalityTracker';
import { MainLayoutContent } from '@/app/(main)/_components/MainLayoutContent/MainLayoutContent';
import { ScenarioCardSkeletonGrid } from '@/app/(main)/scenarios/_components/ScenarioCardSkeletonGrid';
import { ScenarioMasterError } from '@/app/(main)/scenarios/_components/ScenarioMasterError';
import { ScenarioShell } from '@/app/(main)/scenarios/_components/ScenarioShell';
import { ScenariosContent } from '@/app/(main)/scenarios/_components/ScenariosContent';
import * as styles from '@/app/(main)/scenarios/_components/styles';
import { ScenarioDetailSkeleton } from '@/app/(main)/scenarios/[id]/_components/ScenarioDetailSkeleton';
import { buildScenarioSearchUrl } from '@/app/(main)/scenarios/listQuery';
import { loadSearchParams } from '@/app/(main)/scenarios/searchParams';
import { RouteError } from '@/components/blocks/RouteError';
import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';
import { QueryProvider } from '@/components/providers/QueryProvider';
import { AuthProvider } from '@/context';
import { getQueryClient } from '@/lib/queryClient';

import type { Viewer } from '../worker/viewer';

/** まだ移していない画面は、手元で動いている今のアプリに任せる */
const NEXT_ORIGIN = 'http://localhost:3000';

const OpenCurrentApp = () => {
  const href = useLocation({ select: (location) => location.href });
  useEffect(() => window.location.replace(NEXT_ORIGIN + href), [href]);
  return null;
};

const RootError = ({ error }: ErrorComponentProps) => {
  const router = useRouter();
  const href = error instanceof RedirectSignal ? error.href : null;
  useEffect(() => {
    if (href !== null) window.location.replace(NEXT_ORIGIN + href);
  }, [href]);
  return href === null ? (
    <RouteError
      message="画面を読み込めませんでした"
      onRetry={() => router.invalidate()}
    />
  ) : null;
};

const viewerQuery = queryOptions({
  queryKey: ['viewer'],
  queryFn: getViewer,
  staleTime: 0,
  gcTime: Number.POSITIVE_INFINITY,
});

const rootRoute = createRootRoute({
  loader: () => getQueryClient().fetchQuery(viewerQuery),
  staleTime: Number.POSITIVE_INFINITY,
  errorComponent: RootError,
  component: () => {
    const { user, signupAccount, isUnavailable } = rootRoute.useLoaderData();
    return (
      <JotaiProvider>
        <QueryProvider>
          <NuqsAdapter>
            <HeadContent />
            <SystemMessage />
            <AuthProvider
              initialUser={user}
              initialSignupAccount={signupAccount}
              initialIsUnavailable={isUnavailable}
            >
              <MainLayoutContent
                isAuthenticated={user !== null}
                discordDmPrompt={null}
              >
                <Outlet />
              </MainLayoutContent>
            </AuthProvider>
          </NuqsAdapter>
        </QueryProvider>
        <InteractionModalityTracker />
      </JotaiProvider>
    );
  },
});

/** 最初に開いたときだけ、一覧の API を画面の描画より先に呼ぶ */
let hasPreloadedList = false;
const preloadList = (search: string) => {
  if (hasPreloadedList) return;
  hasPreloadedList = true;
  const { sort, ...filter } = loadSearchParams(new URLSearchParams(search));
  preload(buildScenarioSearchUrl(filter, sort, 0), {
    as: 'fetch',
    crossOrigin: 'anonymous',
  });
};

const ScenarioBrowse = () => {
  const { systems, tags } = scenariosRoute.useLoaderData();
  const router = useRouter();
  // カードを押したときに待たないよう、詳細の画面のプログラムを先に読んでおく
  useEffect(() => void router.loadRouteChunk(scenarioDetailRoute), [router]);
  return (
    <ScenarioShell
      list={
        <div className={styles.pageContainer}>
          <Suspense fallback={<ScenarioCardSkeletonGrid />}>
            <ScenariosContent systems={systems} tags={tags} />
          </Suspense>
        </div>
      }
    >
      <Outlet />
    </ScenarioShell>
  );
};

const scenariosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/scenarios',
  staleTime: Number.POSITIVE_INFINITY,
  loader: () => getScenarioMasters(),
  component: ScenarioBrowse,
  errorComponent: () => (
    <ScenarioShell
      list={
        <div className={styles.pageContainer}>
          <ScenarioMasterError />
        </div>
      }
    >
      <Outlet />
    </ScenarioShell>
  ),
});

const scenarioListRoute = createRoute({
  getParentRoute: () => scenariosRoute,
  path: '/',
  loader: ({ location }) => preloadList(location.searchStr),
  head: () => ({
    meta: [
      { title: 'シナリオ検索' },
      { name: 'description', content: 'TRPGシナリオを検索' },
    ],
  }),
});

const scenarioDetailRoute = createRoute({
  getParentRoute: () => scenariosRoute,
  path: '$id',
  loader: ({ params }) => {
    const queryClient = getQueryClient();
    const load = (viewer: Viewer) =>
      loadScenarioDetail(queryClient, viewer.user?.userId ?? null, params.id);
    const viewer = queryClient.getQueryData(viewerQuery.queryKey);
    // すぐ出せるときに骨組みを挟まないよう、待つのは最初に開いたときだけにする
    return viewer === undefined
      ? queryClient.ensureQueryData(viewerQuery).then(load)
      : load(viewer);
  },
  head: () => ({
    meta: [
      { title: 'シナリオ詳細' },
      { name: 'description', content: 'シナリオの詳細情報' },
    ],
  }),
  component: lazyRouteComponent(() => import('./ScenarioDetail')),
  pendingComponent: ScenarioDetailSkeleton,
  errorComponent: () => {
    const router = useRouter();
    return (
      <RouteError
        message="シナリオを読み込めませんでした"
        onRetry={() => router.invalidate()}
      />
    );
  },
});

const otherScreens = ['/scenarios/new', '/scenarios/$id/edit', '$'].map(
  (path) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      component: OpenCurrentApp,
    }),
);

export const createAppRouter = () => {
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      scenariosRoute.addChildren([scenarioListRoute, scenarioDetailRoute]),
      ...otherScreens,
    ]),
    // 押したらすぐ骨組みに切り替える（今の loading.tsx と同じ）
    defaultPendingMs: 0,
    defaultPendingMinMs: 0,
    defaultNotFoundComponent: NotFound,
    scrollRestoration: true,
  });
  setRefreshScreen(() => refreshScenarioDetails(getQueryClient()));
  return router;
};
