import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createSurfaceCallbackFixture as setup } from '../fixtures/surfaceCallbacks';
import { extractDependencies } from './dependencies';
import { createHrefFunctionReader } from './hrefFunctions';
import { DYNAMIC_ROUTE_SEGMENT } from './routes';

const SESSIONS = 'page:src/app/sessions/page.tsx';
const HISTORY = 'page:src/app/sessions/history/page.tsx';
const APPLICATIONS = 'page:src/app/sessions/[id]/applications/page.tsx';
const pages = {
  [SESSIONS]: '/sessions',
  [HISTORY]: '/sessions/history',
  [APPLICATIONS]: '/sessions/[id]/applications',
};
const helpers = {
  'src/hrefs.ts': `
type ListPath = '/sessions' | '/sessions/history';
declare function query(search: string): '' | \`?\${string}\`;
export const listHref = (path: ListPath, search: string) => \`\${path}\${query(search)}\`;
export function detailHref(subpage: string, id: string, search: string) {
  return \`/sessions/\${id}/\${subpage}?returnTo=\${search}\` as const;
}
export const wrapper = (path: ListPath, search: string) => listHref(path, search);
export const outer = (path: ListPath, search: string) => wrapper(path, search);
export const tooDeep = (path: ListPath, search: string) => outer(path, search);
export const feedbackHref = (id: string, search: string) => \`/feedback/\${id}\${search}\`;
`,
};
const serializer = {
  'node_modules/nuqs/index.d.ts': `
export declare function createSerializer(parsers: object): (path: string, params: object) => string;
`,
  'src/search.ts': `
import { createSerializer as create } from 'nuqs';
export const serialize = create({});
`,
};

describe('href 関数の評価', () => {
  it('引数・型付き query・明示 query・深さ3までの呼出を評価する', () => {
    const { context, index, find } = setup(
      `
import { listHref, detailHref, outer, tooDeep } from './hrefs';
declare const search: string;
declare const id: string;
const observed = [listHref('/sessions', search), detailHref('applications', id, search), outer('/sessions/history', search), tooDeep('/sessions', search)];`,
      helpers,
    );
    const observed = find(ts.isArrayLiteralExpression);
    const read = createHrefFunctionReader(context, index);
    expect(observed.elements.map((value) => read(value))).toEqual([
      ['/sessions'],
      [`/sessions/${DYNAMIC_ROUTE_SEGMENT}/applications`],
      ['/sessions/history'],
      undefined,
    ]);
  });

  it('Link と router の遷移を実在する直接ページに結び、union は各候補のページへ結ぶ', () => {
    const { candidate, resolve } = setup(
      `
import { useRouter } from 'next/navigation';
import { listHref, detailHref } from './hrefs';
declare const path: '/sessions' | '/sessions/history';
declare const search: string;
declare const id: string;
const router = useRouter();
const observed = [listHref('/sessions', search), () => router.push(detailHref('applications', id, search)), listHref(path, search), detailHref('missing', id, search)];`,
      helpers,
      pages,
    );
    const { bindings, diagnostics } = resolve([
      candidate(0, { event: 'navigate' }),
      candidate(1),
      candidate(2, { event: 'navigate' }),
      candidate(3, { event: 'navigate' }),
    ]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SESSIONS] },
      { kind: 'resolved', targetIds: [APPLICATIONS] },
      { kind: 'resolved', targetIds: [HISTORY, SESSIONS] },
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_NAVIGATION_UNKNOWN',
    ]);
    expect(bindings[1]?.branches[0]?.flow).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'navigate-to',
          to: { kind: 'node', nodeId: APPLICATIONS },
        }),
      ]),
    );
  });

  it('外のサイトの URL を返す関数は、行き先のホストが決まっているときだけ外への遷移とする', () => {
    const { candidate, resolve } = setup(
      `
import { channelHref, siteHref, prefixHref, mixedHref } from './external';
declare const id: string;
declare const isOutside: boolean;
const observed = [channelHref(id), siteHref(id), prefixHref(id), mixedHref(id, isOutside)];`,
      {
        'src/external.ts': `
export const channelHref = (id: string) => \`https://discord.com/channels/\${id}\`;
export const siteHref = (host: string) => \`https://\${host}/channels\`;
export const prefixHref = (suffix: string) => \`https://discord.com\${suffix}/channels\`;
export const mixedHref = (id: string, isOutside: boolean) => isOutside ? \`https://discord.com/channels/\${id}\` : '/sessions';
`,
      },
      pages,
    );
    const { bindings } = resolve(
      [0, 1, 2, 3].map((position) =>
        candidate(position, { event: 'navigate' }),
      ),
    );
    expect(
      bindings.map(({ branches }) => branches[0]?.resolution.kind),
    ).toEqual([
      'external-navigation',
      'unresolved',
      'unresolved',
      'unresolved',
    ]);
  });

  it('別名をたどって型が決まらない引数は、使う場所で絞り込んだ型で評価する', () => {
    const { candidate, resolve } = setup(
      `
import { listHref } from './hrefs';
declare function pick(): '/sessions' | '/sessions/history' | undefined;
declare const search: string;
const path = pick();
if (path === undefined) throw new Error('一覧ではありません。');
const loose = pick();
const observed = [listHref(path, search), listHref(loose as '/sessions', search)];`,
      helpers,
      pages,
    );
    const { bindings } = resolve([
      candidate(0, { event: 'navigate' }),
      candidate(1, { event: 'navigate' }),
    ]);
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [HISTORY, SESSIONS] },
      // as は外して読むので、絞り込まれていない値は解かない。
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
  });

  it('同じ union 型の引数も mount ごとに渡されたリテラルで評価する', () => {
    const { candidate, resolve, find, owner, index } = setup(
      `
import { listHref } from './hrefs';
declare const path: '/sessions' | '/sessions/history';
const sessionPath = '/sessions';
const historyPath = '/sessions/history';
const observed = [listHref(path, '')];`,
      helpers,
      pages,
    );
    const literal = (text: string) =>
      find(
        (node): node is ts.StringLiteral =>
          ts.isStringLiteral(node) &&
          ts.isVariableDeclaration(node.parent) &&
          node.text === text,
      );
    const sessionPath = literal('/sessions');
    const historyPath = literal('/sessions/history');
    const other = { ...owner, mountSiteIds: ['surface-site:other'] };
    const result = resolve(
      [
        candidate(0, { event: 'navigate' }),
        candidate(0, { event: 'navigate', frame: other }),
      ],
      (frame, node) => {
        if (!ts.isIdentifier(node) || node.text !== 'path') return undefined;
        const supplied = frame === owner ? sessionPath : historyPath;
        return {
          kind: 'bound',
          expression: supplied,
          frame,
          source: index.location(supplied),
        };
      },
    );
    expect(
      result.bindings.map(({ branches }) => branches[0]?.resolution),
    ).toEqual([
      { kind: 'resolved', targetIds: [SESSIONS] },
      { kind: 'resolved', targetIds: [HISTORY] },
    ]);
    expect(result.diagnostics).toEqual([]);
  });

  it('複数の return が同じ pathname なら UI でも解決し、異なる pathname は core だけで集める', () => {
    const { context, index, find } = setup(`
declare const choice: boolean;
const same = () => { if (choice) return '/sessions?q=1'; return '/sessions'; };
const different = () => { if (choice) return '/sessions'; return '/sessions/history'; };
const observed = [same(), different()];`);
    const observed = find(ts.isArrayLiteralExpression);
    const ui = createHrefFunctionReader(context, index);
    const core = createHrefFunctionReader(context, index, { allowUnion: true });
    expect(observed.elements.map((value) => ui(value))).toEqual([
      ['/sessions'],
      undefined,
    ]);
    expect(observed.elements.map((value) => core(value))).toEqual([
      ['/sessions'],
      ['/sessions', '/sessions/history'],
    ]);
  });

  it('条件式の return は、両側を別々の return と同じに読む', () => {
    const { context, index, find } = setup(`
declare const choice: boolean;
declare const search: string;
const same = (q: string) => (q ? (\`/sessions?\${q}\` as const) : '/sessions');
const different = () => (choice ? '/sessions' : choice ? '/sessions/history' : '/sessions');
const opaque = () => (choice ? '/sessions' : search);
const observed = [same(search), different(), opaque()];`);
    const observed = find(ts.isArrayLiteralExpression);
    const ui = createHrefFunctionReader(context, index);
    const core = createHrefFunctionReader(context, index, { allowUnion: true });
    expect(observed.elements.map((value) => ui(value))).toEqual([
      ['/sessions'],
      undefined,
      undefined,
    ]);
    expect(observed.elements.map((value) => core(value))).toEqual([
      ['/sessions'],
      ['/sessions', '/sessions/history'],
      undefined,
    ]);
  });

  it.each([
    [
      '値なし return を含む関数',
      `declare const choice: boolean;
function href() { if (choice) return; return '/sessions'; }`,
    ],
    ['async 関数', `async function href() { return '/sessions'; }`],
    ['generator 関数', `function* href() { return '/sessions'; }`],
  ])('%sは有効な pathname を返す経路があっても保留する', (_, declaration) => {
    const { context, index, find } = setup(`
${declaration}
const observed = [href()];`);
    const observed = find(ts.isArrayLiteralExpression);
    const ui = createHrefFunctionReader(context, index);
    const core = createHrefFunctionReader(context, index, { allowUnion: true });
    expect(observed.elements.map((value) => ui(value))).toEqual([undefined]);
    expect(observed.elements.map((value) => core(value))).toEqual([undefined]);
  });

  it('再帰・循環・let・再代入・変数や片側が不明な条件式の return・不明な query を保留する', () => {
    const { candidate, resolve } = setup(
      `
import { feedbackHref } from './hrefs';
declare const search: string;
declare const choose: boolean;
function recursive(): string { return recursive(); }
const first = (): string => second();
const second = (): string => first();
let mutable = () => '/sessions';
function reassigned() { return '/sessions'; }
reassigned = () => '/sessions/history';
const variable = () => { const path = '/sessions'; return path; };
const conditional = () => choose ? '/sessions' : search;
const mixed = () => { if (choose) return '/sessions'; return search; };
const fallthrough = () => { if (choose) return '/sessions'; };
const partial = (id: string) => \`/sessions/pre-\${id}/applications\`;
const observed = [recursive(), first(), mutable(), reassigned(), variable(), conditional(), mixed(), fallthrough(), partial(search), feedbackHref(search, search)];`,
      helpers,
      { ...pages, 'page:src/app/feedback/[id]/page.tsx': '/feedback/[id]' },
    );
    const { bindings, diagnostics } = resolve(
      Array.from({ length: 10 }, (_, position) =>
        candidate(position, { event: 'navigate' }),
      ),
    );
    for (const { branches } of bindings)
      expect(branches[0]?.resolution).toMatchObject({
        kind: 'unresolved',
        targetIds: [],
      });
    expect(diagnostics).toHaveLength(10);
  });

  it('nuqs の実宣言から作った serializer だけを認定する', () => {
    const { candidate, resolve } = setup(
      `
import { serialize } from './search';
const createSerializer = (_parsers: object) => (_path: string, _params: object) => '/sessions';
const fake = createSerializer({});
const observed = [serialize('/sessions', {}), fake('/sessions', {}), serialize('/missing', {})];`,
      serializer,
      pages,
    );
    const { bindings } = resolve(
      [0, 1, 2].map((position) => candidate(position, { event: 'navigate' })),
    );
    expect(bindings.map(({ branches }) => branches[0]?.resolution)).toEqual([
      { kind: 'resolved', targetIds: [SESSIONS] },
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
      { kind: 'unresolved', targetIds: [], diagnostics: expect.any(Array) },
    ]);
  });

  it('core は union の全ページへ辺を張り、既存の関数の辺も保持する', () => {
    const { context, index, find } = setup(
      `
import { useRouter } from 'next/navigation';
import { listHref } from './hrefs';
import { serialize } from './search';
declare const path: '/sessions' | '/sessions/history';
export function Owner() {
  const router = useRouter();
  router.replace(listHref(path, ''));
  const observed = [listHref(path, ''), serialize('/sessions', {})];
  return observed;
}`,
      {
        ...helpers,
        ...serializer,
        'src/app/sessions/page.tsx': 'export default function Page() {}',
        'src/app/sessions/history/page.tsx':
          'export default function Page() {}',
      },
    );
    const { edges, diagnostics } = extractDependencies(context, index);
    const owner = index.functions.find(({ name }) => name === 'Owner')?.id;
    expect(owner).toBeDefined();
    const ownEdges = edges.filter(({ from }) => from === owner);
    const navigation = find(
      (node): node is ts.CallExpression =>
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'replace',
    );
    const serialization = find(
      (node): node is ts.CallExpression =>
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'serialize',
    );
    expect(ownEdges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'uses',
          to: SESSIONS,
          source: index.location(navigation),
        }),
        expect.objectContaining({
          kind: 'uses',
          to: HISTORY,
          source: index.location(navigation),
        }),
        expect.objectContaining({
          kind: 'uses',
          to: SESSIONS,
          source: index.location(serialization),
        }),
        expect.objectContaining({
          kind: 'calls',
          to: 'function:src/hrefs.ts#listHref',
        }),
      ]),
    );
    expect(
      diagnostics.filter(
        ({ anchor }) => !isNil(anchor) && anchor.ownerId === owner,
      ),
    ).toEqual([]);
  });

  it('core の union は8件以下で、1件でも route がなければ辺を張らない', () => {
    const { context, index, find } = setup(
      `
const href = (path: string, query: string) => \`\${path}?q=\${query}\`;
declare const eight: '/a' | '/b' | '/c' | '/d' | '/e' | '/f' | '/g' | '/h';
declare const nine: typeof eight | '/i';
const observed = [href(eight, ''), href(nine, '')];`,
      { 'src/app/a/page.tsx': 'export default function Page() {}' },
    );
    const read = createHrefFunctionReader(context, index, { allowUnion: true });
    const observed = find(ts.isArrayLiteralExpression);
    const [eight, nine] = observed.elements;
    expect(isNil(eight) ? undefined : read(eight)).toHaveLength(8);
    expect(isNil(nine) ? undefined : read(nine)).toBeUndefined();
    const { edges } = extractDependencies(context, index);
    expect(edges.filter(({ to }) => to.startsWith('page:'))).toEqual([]);
  });
});
