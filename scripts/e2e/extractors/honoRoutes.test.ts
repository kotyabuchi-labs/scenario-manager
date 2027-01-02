import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { HONO_LIBRARY } from '../fixtures/hono';
import { createSurfaceCallbackFixture } from '../fixtures/surfaceCallbacks';
import { createSourceIndex } from '../sourceIndex';
import { extractActions } from './actions';
import { extractDependencies } from './dependencies';
import { diagnoseUncheckedApis, extractHonoApis } from './honoRoutes';

const SERVER = {
  ...HONO_LIBRARY,
  'src/app/scenarios/actions.ts': `
export async function saveScenario(id: string) { return id; }
export async function unused() {}`,
  'src/app/scenarios/viewModel.ts':
    'export async function getScenario(id: string) { return id; }',
  'src/server/routes/scenarios.ts': `
import { Hono } from 'hono';
import { saveScenario } from '../../app/scenarios/actions';
import { getScenario } from '../../app/scenarios/viewModel';
export const scenarioRoutes = new Hono()
  .get('/scenarios/:id', async (c) => c.json(await getScenario(c.req.param('id'))))
  .put('/scenarios/:id', async (c) => c.json(await saveScenario(c.req.param('id'))));`,
  'src/server/api.ts': `
import { Hono } from 'hono';
import { scenarioRoutes } from './routes/scenarios';
export const api = new Hono().basePath('/api').route('/', scenarioRoutes);`,
  'src/spa/api.ts': `
import { hc } from 'hono/client';
export const api = hc<unknown>('/');`,
};
const READ = 'api:GET /api/scenarios/:id';
const SAVE = 'action:src/app/scenarios/actions.ts#saveScenario';

const extract = (extra: Record<string, string> = {}) => {
  const context = createSourceFixture({ ...SERVER, ...extra });
  const index = createSourceIndex(context);
  return {
    apis: extractHonoApis(context, index),
    actions: extractActions(context, index),
    dependencies: extractDependencies(context, index),
  };
};

describe('Hono の登録', () => {
  it('読み取りは載せた場所まで含めた URL の API、保存は actions.ts の関数を入口にする', () => {
    const { apis, actions } = extract();
    expect(apis.diagnostics).toEqual([]);
    expect(apis.nodes).toEqual([
      expect.objectContaining({
        id: READ,
        kind: 'api',
        method: 'GET',
        url: '/api/scenarios/:id',
      }),
    ]);
    expect(actions.diagnostics).toEqual([]);
    expect(actions.nodes.map(({ id }) => id)).toEqual([SAVE]);
  });

  it('入口から、登録した処理を通って、処理が呼ぶ関数までたどれる', () => {
    const { apis, dependencies } = extract();
    expect(dependencies.diagnostics).toEqual([]);
    const reach = (from: string) => {
      const handler = apis.edges.find((edge) => edge.from === from)?.to;
      return dependencies.edges
        .filter((edge) => edge.from === handler && edge.kind === 'calls')
        .map(({ to }) => to);
    };
    expect(reach(READ)).toEqual([
      'function:src/app/scenarios/viewModel.ts#getScenario',
    ]);
    expect(reach(SAVE)).toEqual([
      'function:src/app/scenarios/actions.ts#saveScenario',
    ]);
  });

  it('前に挟む処理を追えない呼び出しにせず、変えたときに通る登録すべてへつなぐ', () => {
    const { apis, dependencies } = extract({
      'src/server/api.ts': `
import { Hono } from 'hono';
import type { Context, Next } from 'hono';
import { scenarioRoutes } from './routes/scenarios';
const limit = async (c: Context, next: Next) => { await next(); };
const requireLogin = async (c: Context, next: Next) => { await next(); };
export const api = new Hono().basePath('/api');
api.use(limit);
api.use('/scenarios/*', async (_, next) => { await next(); });
api.route('/', scenarioRoutes);
api.get('/me', requireLogin, (c) => c.json(1));`,
    });
    expect(apis.diagnostics).toEqual([]);
    expect(dependencies.diagnostics).toEqual([]);
    const through = (name: string) =>
      apis.edges
        .filter(({ to }) => to === `function:src/server/api.ts#${name}`)
        .map(({ from }) => from)
        .sort();
    expect(through('limit')).toEqual([SAVE, 'api:GET /api/me', READ]);
    expect(through('requireLogin')).toEqual(['api:GET /api/me']);
  });

  it('同じファイルの別のアプリに同じ短い URL があっても、処理を混ぜない', () => {
    const { apis, dependencies } = extract({
      'src/server/api.ts': `
import { Hono } from 'hono';
import { getScenario } from '../app/scenarios/viewModel';
import { scenarioRoutes } from './routes/scenarios';
const first = new Hono().get('/', async (c) => c.json(await getScenario('1')));
const second = new Hono().get('/', (c) => c.json(1));
export const api = new Hono().route('/a', first).route('/b', second).route('/', scenarioRoutes);`,
    });
    const calls = (id: string) =>
      dependencies.edges.filter(
        ({ from, kind }) =>
          kind === 'calls' &&
          from === apis.edges.find((edge) => edge.from === id)?.to,
      );
    expect(calls('api:GET /a')).toHaveLength(1);
    expect(calls('api:GET /b')).toEqual([]);
  });

  it('settingsActions.ts のような名前のファイルの関数も、保存の入口にする', () => {
    const { actions } = extract({
      'src/app/settings/pushActions.ts':
        'export async function enablePush() {}',
      'src/server/routes/scenarios.ts': `
import { Hono } from 'hono';
import { enablePush } from '../../app/settings/pushActions';
export const scenarioRoutes = new Hono()
  .post('/push', async (c) => c.json(await enablePush()));`,
    });
    expect(actions.nodes.map(({ id }) => id)).toEqual([
      'action:src/app/settings/pushActions.ts#enablePush',
    ]);
  });

  it.each([
    [
      'HONO_UNMOUNTED_APP',
      "export const other = new Hono().get('/x', (c) => c.json(1));",
    ],
    ['HONO_DUPLICATE_ROUTE', "api.get('/scenarios/:id', (c) => c.json(1));"],
    [
      'HONO_UNRESOLVED_ROUTE',
      'declare const path: string; api.get(path, (c) => c.json(1));',
    ],
    [
      'HONO_UNRESOLVED_ROUTE',
      "declare const handler: (c: unknown) => unknown; api.get('/x', handler);",
    ],
    [
      'HONO_UNRESOLVED_APP',
      "declare const app: Hono; app.get('/x', (c) => c.json(1));",
    ],
    ['HONO_UNRESOLVED_MOUNT', "declare const app: Hono; api.route('/x', app);"],
    ['HONO_UNSUPPORTED_REGISTRATION', "api.all('/x', (c) => c.json(1));"],
    ['HONO_UNSUPPORTED_REGISTRATION', "api.mount('/x', () => 1);"],
  ])('入口を決められない登録は %s で失敗させる: %s', (code, source) => {
    const { apis } = extract({
      'src/server/api.ts': `${SERVER['src/server/api.ts']}\n${source}`,
    });
    expect(apis.diagnostics).toEqual([
      ...(code === 'HONO_UNMOUNTED_APP'
        ? [expect.objectContaining({ code, severity: 'error' })]
        : []),
      expect.objectContaining({ code, severity: 'error' }),
    ]);
  });
});

describe('利用者の確認', () => {
  const uncheckedOf = (route: string) => {
    const context = createSourceFixture({
      ...HONO_LIBRARY,
      'src/lib/currentUser.ts': `
export async function getCurrentViewer() {}
export async function getCurrentUserId() { await getCurrentViewer(); }`,
      'src/server/allowGuest.ts': `
import type { Context, Next } from 'hono';
export async function allowGuest(_c: Context, next: Next) { await next(); }`,
      'src/app/notes/actions.ts': `
import { getCurrentUserId } from '../../lib/currentUser';
export async function saveNote() { await getCurrentUserId(); }`,
      'src/server/requireViewer.ts': `
import type { Context, Next } from 'hono';
import { getCurrentUserId } from '../lib/currentUser';
export async function requireViewer(_c: Context, next: Next) { await getCurrentUserId(); await next(); }`,
      'src/app/notes/viewModel.ts': 'export async function getNotes() {}',
      'src/server/api.ts': `
import { Hono } from 'hono';
import { getNotes } from '../app/notes/viewModel';
import { saveNote } from '../app/notes/actions';
import { allowGuest } from './allowGuest';
import { requireViewer } from './requireViewer';
export const api = new Hono().basePath('/api')${route};`,
    });
    const index = createSourceIndex(context);
    const { edges } = extractDependencies(context, index);
    return diagnoseUncheckedApis(context, index, edges).map(
      ({ code, message }) => [code, message.split(' は、')[0]],
    );
  };

  it.each([
    [
      '読み取り',
      ".get('/notes', async (c) => c.json(await getNotes()))",
      'GET',
    ],
    ['保存', ".post('/notes', async (c) => c.json(await getNotes()))", 'POST'],
    [
      'ほかの登録のために宣言しただけ',
      ".use('/public', allowGuest).post('/notes', async (c) => c.json(await getNotes()))",
      'POST',
    ],
  ])('確かめずに答える登録を失敗にする（%s）', (_kind, route, method) => {
    expect(uncheckedOf(route)).toEqual([
      ['HONO_UNCHECKED_VIEWER', `${method} /api/notes`],
    ]);
  });

  it.each([
    [
      '処理が呼ぶ関数の中で確かめている',
      ".post('/notes', async (c) => c.json(await saveNote()))",
    ],
    [
      '処理の前に確かめている',
      ".post('/notes', requireViewer, async (c) => c.json(await getNotes()))",
    ],
    [
      '誰が呼んでもよいと宣言している',
      ".get('/notes', allowGuest, async (c) => c.json(await getNotes()))",
    ],
  ])('%s登録は通す', (_case, route) => {
    expect(uncheckedOf(route)).toEqual([]);
  });
});

describe('hono/client の呼び出し', () => {
  const targets = (body: string) =>
    createSurfaceCallbackFixture(
      `import { api } from './spa/api';
export function Owner() {
  const observed = [async () => { ${body} }];
  return observed;
}`,
      SERVER,
    );

  it.each([
    "await api.api.scenarios[':id'].$put({ param: { id: '1' } });",
    "const scenario = api.api.scenarios[':id']; await scenario.$put();",
    "const response = await api.api.scenarios[':id'].$put(); await response.json();",
  ])('操作から保存の処理まで結ぶ: %s', (body) => {
    const fixture = targets(body);
    expect(
      fixture.resolve([fixture.candidate(0)]).bindings[0]?.branches[0]
        ?.resolution,
    ).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it.each([
    "await save(api.api.scenarios[':id'].$put());",
    "await saveLater(() => api.api.scenarios[':id'].$put());",
  ])('失敗の扱いをまとめた共通の関数を通しても、保存の処理まで結ぶ: %s', (body) => {
    const fixture = createSurfaceCallbackFixture(
      `import { save, saveLater } from './spa/save';
import { api } from './spa/api';
export function Owner() {
  const observed = [async () => { ${body} }];
  return observed;
}`,
      {
        ...SERVER,
        'src/spa/save.ts': `import { type ClientResponse, parseResponse } from 'hono/client';
export const save = async (request: Promise<ClientResponse>) => {
  const saved = await parseResponse(request);
  return saved;
};
export const saveLater = async (send: () => Promise<ClientResponse>) => save(send());`,
      },
    );
    expect(
      fixture.resolve([fixture.candidate(0)]).bindings[0]?.branches[0]
        ?.resolution,
    ).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it.each([
    'await api.api.sessions.$put();',
    "await api.api.scenarios[':id'].$post();",
    'declare const key: string; await api.api.scenarios[key].$put();',
  ])('登録に結べない呼び出しは未解決のまま残す: %s', (body) => {
    const fixture = targets(body);
    expect(
      fixture.resolve([fixture.candidate(0)]).bindings[0]?.branches[0]
        ?.resolution.kind,
    ).toBe('unresolved');
    expect(
      extract({
        'src/screen.ts': `import { api } from './spa/api';
export const load = async () => { ${body} };`,
      }).dependencies.diagnostics,
    ).toContainEqual(expect.objectContaining({ code: 'UNRESOLVED_CALL' }));
  });

  it('読み取りの呼び出しを、API の入口への依存にする', () => {
    expect(
      extract({
        'src/screen.ts': `import { api } from './spa/api';
export const load = async () => { await api.api.scenarios[':id'].$get(); };`,
      }).dependencies.edges,
    ).toContainEqual(
      expect.objectContaining({
        from: 'function:src/screen.ts#load',
        to: READ,
        kind: 'uses',
      }),
    );
  });
});
