import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';

import type {
  InventoryDiagnostic,
  InventoryEdge,
  InventoryNode,
} from '../inventorySchema';
import type { SourceContext } from '../source';
import type { FunctionRecord, SourceIndex } from '../sourceIndex';
import type { ScopedCallback } from './reactMemoCallbacks';

type Method = NonNullable<InventoryNode['method']>;
type InlineHandler = ts.ArrowFunction | ts.FunctionExpression;
type HonoRoute = {
  method: Method;
  path: string;
  call: ts.CallExpression;
  /** 登録した処理。名前のある関数か、その場に書いた関数 */
  handler: FunctionRecord | ScopedCallback;
  /** 処理の前に通る関数（ログインの確認など）。変えたときに、この登録のテストも選ぶために持つ */
  middlewares: HonoRoute['handler'][];
  /** middlewares のうち、この登録に直接付けたもの */
  ownMiddlewares: HonoRoute['handler'][];
  /** 処理が直接呼ぶ actions.ts の関数。無ければ登録そのものを API の入口にする */
  actions: FunctionRecord[];
};
type App = { node: ts.NewExpression; prefix: string };

const HONO_PACKAGE = /\/node_modules\/hono\//u;
const REGISTRATIONS = new Map<string, Method>([
  ['get', 'GET'],
  ['post', 'POST'],
  ['put', 'PUT'],
  ['patch', 'PATCH'],
  ['delete', 'DELETE'],
]);
/** URL を登録しないメソッド。ここに無いもの（all・on・mount など）は、API の入口を1つに決められない */
const NON_REGISTRATIONS = new Set([
  'basePath',
  'fetch',
  'notFound',
  'onError',
  'request',
  'route',
  'use',
]);
/** 保存の処理を置くファイル（actions.ts・pushActions.ts など） */
const ACTIONS_FILE = /\/(?:actions|\w+Actions)\.ts$/u;
/** 登録済みの利用者かを確かめる関数。getCurrentUserId もここを通る */
const VIEWER_CHECK = 'function:src/lib/currentUser.ts#getCurrentViewer';
/** 利用者を確かめなくてよい登録の宣言 */
const GUEST_DECLARATION = 'function:src/server/allowGuest.ts#allowGuest';
const MAX_ALIAS_DEPTH = 20;

export const isHonoDeclaration = (node: ts.Node) =>
  HONO_PACKAGE.test(node.getSourceFile().fileName.replaceAll('\\', '/'));

const joinPath = (...parts: string[]) =>
  `/${parts
    .flatMap((part) => part.split('/'))
    .filter((part) => part !== '')
    .join('/')}`;

const textOf = (node: ts.Expression | undefined) =>
  !isNil(node) && ts.isStringLiteralLike(node) ? node.text : undefined;

export const honoApiId = ({
  method,
  path,
}: Pick<HonoRoute, 'method' | 'path'>) => `api:${method} ${path}`;
export const actionEntryId = ({ source, name }: FunctionRecord) =>
  `action:${source.file}#${name}`;

/** Hono の登録を読み、URL・処理と、画面からの呼び出し（`hono/client`）を結び付ける。 */
const readHonoRoutes = (context: SourceContext, index: SourceIndex) => {
  const { checker } = context;
  const routes: HonoRoute[] = [];
  const diagnostics: InventoryDiagnostic[] = [];
  const appCalls = new Set<ts.CallExpression>();
  const mounts = new Map<ts.NewExpression, App[]>();
  const diagnose = (node: ts.Node, code: string, message: string) => {
    diagnostics.push({
      code,
      severity: 'error',
      message,
      source: index.location(node),
    });
  };

  const constInitializer = (value: ts.Expression) => {
    if (!ts.isIdentifier(value)) return undefined;
    const symbol = index.valueSymbol(value);
    if (isNil(symbol)) return undefined;
    const declaration = (
      symbol.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(symbol)
        : symbol
    ).valueDeclaration;
    return !isNil(declaration) &&
      ts.isVariableDeclaration(declaration) &&
      (ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const) !== 0
      ? declaration.initializer
      : undefined;
  };

  /** Hono のアプリのメソッドの呼び出しなら、その名前を返す。 */
  const appMember = (call: ts.Expression) => {
    if (
      !ts.isCallExpression(call) ||
      !ts.isPropertyAccessExpression(call.expression)
    )
      return undefined;
    const { name } = call.expression;
    const origins = checker.getSymbolAtLocation(name)?.declarations ?? [];
    return origins.length > 0 &&
      origins.every(
        (node) =>
          isHonoDeclaration(node) &&
          ts.isClassDeclaration(node.parent) &&
          node.parent.name?.text === 'Hono',
      )
      ? { name: name.text, receiver: call.expression.expression }
      : undefined;
  };

  /** メソッドのつなぎと const をさかのぼり、元の `new Hono()` と basePath を返す。 */
  const readApp = (
    input: ts.Expression,
    depth = MAX_ALIAS_DEPTH,
  ): App | undefined => {
    if (depth === 0) return undefined;
    const value = unwrapExpression(input);
    if (ts.isNewExpression(value)) return { node: value, prefix: '' };
    const member = appMember(value);
    if (isNil(member)) {
      const initializer = constInitializer(value);
      return isNil(initializer) ? undefined : readApp(initializer, depth - 1);
    }
    const app = readApp(member.receiver, depth - 1);
    if (isNil(app) || member.name !== 'basePath') return app;
    const prefix = ts.isCallExpression(value)
      ? textOf(value.arguments[0])
      : undefined;
    return isNil(prefix)
      ? undefined
      : { ...app, prefix: joinPath(app.prefix, prefix) };
  };

  const calls: { call: ts.CallExpression; name: string; app: App }[] = [];
  const collect = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const member = appMember(node);
      if (!isNil(member)) {
        appCalls.add(node);
        const isRoute = REGISTRATIONS.has(member.name);
        if (!isRoute && !NON_REGISTRATIONS.has(member.name))
          diagnose(
            node,
            'HONO_UNSUPPORTED_REGISTRATION',
            `Hono の .${member.name}() は、API の入口を1つに決められません。.get()・.put() などで1つずつ登録してください。`,
          );
        else if (isRoute || ['route', 'use'].includes(member.name)) {
          const app = readApp(member.receiver);
          if (isNil(app))
            diagnose(
              node,
              'HONO_UNRESOLVED_APP',
              'Hono の登録先を確定できません。const に置いた new Hono() につないでください。',
            );
          else calls.push({ call: node, name: member.name, app });
        }
      }
    }
    ts.forEachChild(node, collect);
  };
  for (const { sourceFile } of context.files) collect(sourceFile);

  for (const { call, name, app } of calls) {
    if (name !== 'route') continue;
    const prefix = textOf(call.arguments[0]);
    const child = isNil(call.arguments[1])
      ? undefined
      : readApp(call.arguments[1]);
    if (isNil(prefix) || isNil(child)) {
      diagnose(
        call,
        'HONO_UNRESOLVED_MOUNT',
        'Hono の .route() に載せるアプリと場所を確定できません。',
      );
      continue;
    }
    mounts.set(child.node, [
      ...(mounts.get(child.node) ?? []),
      { ...app, prefix: joinPath(app.prefix, prefix) },
    ]);
  }

  /** アプリが載っている場所。どこにも載せていないアプリは、Worker が直接使う一番外側とみなす。 */
  const mountedAt = (
    node: ts.NewExpression,
    seen: ReadonlySet<ts.Node> = new Set(),
  ): string[] => {
    if (seen.has(node)) return [];
    const parents = mounts.get(node);
    return isNil(parents)
      ? ['']
      : parents.flatMap((parent) =>
          mountedAt(parent.node, new Set([...seen, node])).map((base) =>
            joinPath(base, parent.prefix),
          ),
        );
  };
  const outermost = new Set(
    calls.flatMap(({ app }) => (mounts.has(app.node) ? [] : [app.node])),
  );
  if (outermost.size > 1)
    for (const node of outermost)
      diagnose(
        node,
        'HONO_UNMOUNTED_APP',
        'どこにも載せていない Hono のアプリが複数あります。一番外側のアプリに .route() で載せてください。',
      );

  const toHandler = (
    input: ts.Expression | undefined,
    label: string,
  ): HonoRoute['handler'] | undefined => {
    if (isNil(input)) return undefined;
    const value = unwrapExpression(input);
    if (!ts.isArrowFunction(value) && !ts.isFunctionExpression(value))
      return index.resolveFunction(value);
    const registered = index.getFunction(value);
    if (!isNil(registered)) return registered;
    const ownerId = index.moduleId(value);
    if (isNil(ownerId)) return undefined;
    const name = `callback:hono:${label}`;
    return {
      id: `function:${index.idPath(value)}#${encodeURIComponent(name)}`,
      name,
      ownerId,
      body: value satisfies InlineHandler,
    };
  };

  const middlewares = new Map<ts.NewExpression, HonoRoute['handler'][]>();
  for (const [order, { call, name, app }] of calls.entries()) {
    if (name !== 'use') continue;
    const found = call.arguments.flatMap((argument, position) => {
      const handler = toHandler(argument, `use ${order} ${position}`);
      return isNil(handler) ? [] : [handler];
    });
    middlewares.set(app.node, [...(middlewares.get(app.node) ?? []), ...found]);
  }
  /** そのアプリと、載せている外側のアプリの .use() で通す関数。 */
  const appMiddlewares = (
    node: ts.NewExpression,
    seen: ReadonlySet<ts.Node> = new Set(),
  ): HonoRoute['handler'][] =>
    seen.has(node)
      ? []
      : [
          ...(middlewares.get(node) ?? []),
          ...(mounts.get(node) ?? []).flatMap((parent) =>
            appMiddlewares(parent.node, new Set([...seen, node])),
          ),
        ];

  /** 処理が直接呼ぶ、actions.ts のいちばん外側の関数。 */
  const calledActions = (handler: HonoRoute['handler']) => {
    const found = new Map<string, FunctionRecord>();
    const visit = (node: ts.Node) => {
      const target = ts.isCallExpression(node)
        ? index.resolveFunction(node.expression)
        : undefined;
      if (
        !isNil(target) &&
        ACTIONS_FILE.test(target.source.file) &&
        target.id === `function:${target.source.file}#${target.name}`
      )
        found.set(target.id, target);
      ts.forEachChild(node, visit);
    };
    visit('body' in handler ? handler.body : handler.node);
    return [...found.values()];
  };

  const byKey = new Map<string, HonoRoute>();
  for (const { call, name, app } of calls) {
    const method = REGISTRATIONS.get(name);
    if (isNil(method)) continue;
    const local = textOf(call.arguments[0]);
    const paths = mountedAt(app.node).map((base) =>
      joinPath(base, app.prefix, local ?? ''),
    );
    const label = `${method} ${paths[0]}`;
    const handler =
      call.arguments.length < 2
        ? undefined
        : toHandler(call.arguments.at(-1), label);
    if (isNil(local) || isNil(handler)) {
      diagnose(
        call,
        'HONO_UNRESOLVED_ROUTE',
        'Hono の登録の URL か処理を確定できません。URL は文字列で書き、処理は最後の引数に関数で渡してください。',
      );
      continue;
    }
    const actions = calledActions(handler);
    const ownMiddlewares = call.arguments
      .slice(1, -1)
      .flatMap((argument, position) => {
        const middleware = toHandler(argument, `${label} ${position}`);
        return isNil(middleware) ? [] : [middleware];
      });
    const before = [...appMiddlewares(app.node), ...ownMiddlewares];
    for (const path of paths) {
      const route = {
        method,
        path,
        call,
        handler,
        middlewares: before,
        ownMiddlewares,
        actions,
      };
      const key = honoApiId(route);
      if (byKey.has(key)) {
        diagnose(
          call,
          'HONO_DUPLICATE_ROUTE',
          `同じ URL とメソッドが2か所で登録されています: ${method} ${route.path}`,
        );
        continue;
      }
      byKey.set(key, route);
      routes.push(route);
    }
  }

  const isClientFactory = (value: ts.Expression) => {
    const symbol = checker.getSymbolAtLocation(value);
    const origins =
      (isNil(symbol)
        ? undefined
        : symbol.flags & ts.SymbolFlags.Alias
          ? checker.getAliasedSymbol(symbol)
          : symbol
      )?.declarations ?? [];
    return (
      origins.length > 0 &&
      origins.every(
        (node) =>
          isHonoDeclaration(node) &&
          ts.isVariableDeclaration(node) &&
          node.name.getText() === 'hc',
      )
    );
  };

  /**
   * `api.api.scenarios[':id'].$get()` の形の呼び出しを、URL で登録に結ぶ。
   * hono/client の呼び出しでなければ undefined、登録が見つからなければ route の無い値を返す。
   */
  const readClientCall = (
    call: ts.CallExpression,
  ): { route?: HonoRoute } | undefined => {
    const callee = unwrapExpression(call.expression);
    if (!ts.isPropertyAccessExpression(callee)) return undefined;
    const method = callee.name.text.startsWith('$')
      ? REGISTRATIONS.get(callee.name.text.slice(1))
      : undefined;
    if (isNil(method)) return undefined;
    const segments: (string | undefined)[] = [];
    let value = unwrapExpression(callee.expression);
    for (let depth = 0; depth < MAX_ALIAS_DEPTH; depth++) {
      if (ts.isPropertyAccessExpression(value)) {
        segments.unshift(value.name.text);
        value = unwrapExpression(value.expression);
      } else if (ts.isElementAccessExpression(value)) {
        segments.unshift(textOf(value.argumentExpression));
        value = unwrapExpression(value.expression);
      } else if (ts.isCallExpression(value)) {
        if (!isClientFactory(value.expression)) return undefined;
        const base = textOf(value.arguments[0]);
        if (isNil(base) || segments.some(isNil)) return {};
        const parts = segments.filter((part) => !isNil(part));
        // hono/client は「/」の登録を index と書く
        if (parts.at(-1) === 'index') parts.pop();
        const route = byKey.get(
          honoApiId({ method, path: joinPath(base, ...parts) }),
        );
        return isNil(route) ? {} : { route };
      } else {
        const initializer = constInitializer(value);
        if (isNil(initializer)) return undefined;
        value = unwrapExpression(initializer);
      }
    }
    return undefined;
  };

  return {
    routes,
    diagnostics,
    readClientCall,
    /** アプリのメソッドの呼び出しか。 */
    isAppCall: (call: ts.CallExpression) => appCalls.has(call),
  };
};

type HonoRoutes = ReturnType<typeof readHonoRoutes>;
const cache = new WeakMap<SourceIndex, HonoRoutes>();

/** Action・依存・操作の3つの抽出が同じ登録を見るので、1つの索引につき1回だけ読む。 */
export const createHonoRoutes = (
  context: SourceContext,
  index: SourceIndex,
): HonoRoutes => {
  const cached = cache.get(index);
  if (!isNil(cached)) return cached;
  const routes = readHonoRoutes(context, index);
  cache.set(index, routes);
  return routes;
};

/** 登録を呼んだときに動く入口。保存の処理なら Action、それ以外は API。 */
export const honoTargetIds = (route: HonoRoute) =>
  route.actions.length > 0
    ? route.actions.map(actionEntryId)
    : [honoApiId(route)];

/** actions.ts の関数を呼ばない登録を API の入口にし、どの入口からも登録した処理をたどれるようにする。 */
export const extractHonoApis = (context: SourceContext, index: SourceIndex) => {
  const { routes, diagnostics } = createHonoRoutes(context, index);
  const nodes: InventoryNode[] = [];
  const edges: InventoryEdge[] = [];
  for (const route of routes) {
    const source = index.location(route.call);
    if (route.actions.length === 0)
      nodes.push({
        id: honoApiId(route),
        kind: 'api',
        symbol: route.method,
        method: route.method,
        url: route.path,
        source,
        slots: [],
      });
    for (const from of honoTargetIds(route))
      for (const { id } of [...route.middlewares, route.handler])
        edges.push({ from, to: id, kind: 'uses', source });
  }
  return { nodes, edges, diagnostics };
};

/**
 * 利用者を確かめない登録を失敗にする。
 * 確認の書き忘れは、画面を見ても普通のテストでも気づけないので、確かめるか、要らないと宣言するかのどちらかを求める。
 */
export const diagnoseUncheckedApis = (
  context: SourceContext,
  index: SourceIndex,
  edges: readonly InventoryEdge[],
): InventoryDiagnostic[] => {
  const calls = new Map<string, string[]>();
  for (const { from, to, kind } of edges)
    if (kind === 'calls') calls.set(from, [...(calls.get(from) ?? []), to]);
  const checksViewer = (start: string) => {
    const found = new Set([start]);
    // 調べる間に見つけたものも、続けて調べる
    for (const id of found) for (const to of calls.get(id) ?? []) found.add(to);
    return found.has(VIEWER_CHECK);
  };
  return createHonoRoutes(context, index).routes.flatMap((route) =>
    route.ownMiddlewares.some(
      ({ id }) => id === GUEST_DECLARATION || checksViewer(id),
    ) || checksViewer(route.handler.id)
      ? []
      : [
          {
            code: 'HONO_UNCHECKED_VIEWER',
            severity: 'error',
            message: `${route.method} ${route.path} は、登録済みの利用者かを確かめていません。getCurrentUserId か getCurrentViewer で確かめ、確かめられなければ失敗を返してください。誰が呼んでもよい API なら、登録に allowGuest（src/server/allowGuest.ts）を付けます。`,
            source: index.location(route.call),
          } as const,
        ],
  );
};

export type { HonoRoute };
