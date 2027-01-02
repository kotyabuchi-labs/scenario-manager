import { Hono } from 'hono';
import { contextStorage } from 'hono/context-storage';
import { csrf } from 'hono/csrf';
import { isNil } from 'ramda';

import { RedirectSignal } from './shims/navigation';

import { REQUEST_RATE_LIMIT_PERIOD_SECONDS } from '@/lib/requestRateLimit';

import type { Env } from './context';

const app = new Hono<Env>().basePath('/api');

app.use(async (c, next) => {
  // 今の src/lib/requestRateLimit.ts と同じ制限。制限の仕組みの不調では止めない
  const ip = c.req.header('cf-connecting-ip');
  const limit = isNil(ip)
    ? undefined
    : await c.env.REQUEST_RATE_LIMITER?.limit({ key: ip }).catch(
        () => undefined,
      );
  if (limit?.success === false) {
    return c.text('アクセスが集中しています。1分たつと、また開けます。', 429, {
      'Retry-After': String(REQUEST_RATE_LIMIT_PERIOD_SECONDS),
    });
  }
  c.set('dbClients', new Map());
  await next();
  // ログアウトのあとに「戻る」で、ブラウザーに残った本人の応答を使わせない
  c.header('Cache-Control', 'private, no-store');
  return undefined;
});
app.use(contextStorage(), csrf());

/** 今の Route Handler を、そのまま載せる */
const routeHandlers = {
  '/scenarios/search': () => import('@/app/api/scenarios/search/route'),
  '/scenarios/:id/reviews': () =>
    import('@/app/api/scenarios/[id]/reviews/route'),
  '/notifications/summary': () =>
    import('@/app/api/notifications/summary/route'),
};
for (const [path, load] of Object.entries(routeHandlers)) {
  app.get(path, async (c) => {
    const { GET } = (await load()) as unknown as {
      GET: (
        request: Request,
        context: { params: Promise<Record<string, string>> },
      ) => Promise<Response>;
    };
    const request = Object.defineProperty(c.req.raw, 'nextUrl', {
      value: new URL(c.req.url),
    });
    const response = await GET(request, {
      params: Promise.resolve(c.req.param()),
    });
    // ログインの更新で付けた Set-Cookie を落とさないよう、c から応答を作り直す
    return c.newResponse(response.body, response);
  });
}

/** 画面を開くときの読み取り。中身は今の viewModel・adapter のまま。画面は hono/client で型ごと使う */
const reads = new Hono<Env>()
  .get('/me', async (c) => {
    const { getViewer } = await import('./viewer');
    return c.json(await getViewer(), 200);
  })
  .get('/scenarios/masters', async (c) => {
    const { getAllSystems, getAllTags } = await import(
      '@/app/(main)/scenarios/adapter'
    );
    const [systems, tags] = await Promise.all([getAllSystems(), getAllTags()]);
    return systems.success && tags.success
      ? c.json({ systems: systems.data, tags: tags.data }, 200)
      : c.json({ error: '絞り込みの選択肢を読み込めませんでした' }, 500);
  })
  .get('/scenarios/:id', async (c) => {
    const { getScenarioDetailViewModel } = await import(
      '@/app/(main)/scenarios/[id]/viewModel'
    );
    const viewModel = await getScenarioDetailViewModel(c.req.param('id'));
    return isNil(viewModel)
      ? c.json({ error: 'シナリオがありません' }, 404)
      : c.json(viewModel, 200);
  });
app.route('/', reads);

/** 'use server' のファイル。今も書き出した関数はすべて外から呼べるので、公開の範囲は変わらない */
const actionModules: Record<string, () => Promise<Record<string, unknown>>> = {
  scenarios: () => import('@/app/(main)/scenarios/[id]/actions'),
  notifications: () => import('@/app/(main)/notifications/actions'),
  logout: () => import('@/app/(auth)/logout/actions'),
};
app.post('/actions/:module/:name', async (c) => {
  const { module, name } = c.req.param();
  const load = Object.hasOwn(actionModules, module)
    ? actionModules[module]
    : undefined;
  const exports = await load?.();
  const action =
    !isNil(exports) && Object.hasOwn(exports, name) ? exports[name] : undefined;
  const args: unknown = await c.req.json();
  if (typeof action !== 'function' || !Array.isArray(args)) {
    return c.json({ error: 'その操作はありません' }, 404);
  }
  try {
    return c.json({ value: await action(...args) });
  } catch (error) {
    if (error instanceof RedirectSignal)
      return c.json({ redirect: error.href });
    throw error;
  }
});

export type Api = typeof reads;
export default app;
