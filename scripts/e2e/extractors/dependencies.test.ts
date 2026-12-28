import { isNil } from 'ramda';
import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import boundaries from '../fixtures/dependencies/boundaries.json';
import fixture from '../fixtures/dependencies/graph.json';
import { diagnosticAnchorSchema, inventorySchema } from '../inventorySchema';
import { createSourceIndex } from '../sourceIndex';
import { extractDependencies } from './dependencies';
import { createProgramParameterCallers } from './localParameterCallers';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const extract = (files: Record<string, string> = fixture) => {
  const context = createSourceFixture(files);
  const index = createSourceIndex(context);
  return {
    context,
    index,
    result: extractDependencies(context, index),
  };
};
const hasEdge = (
  edges: ReturnType<typeof extract>['result']['edges'],
  from: string,
  to: string,
  kind: string,
) =>
  edges.some(
    (edge) => edge.from === from && edge.to === to && edge.kind === kind,
  );

describe('Zodの検証時の呼出依存', () => {
  it('入れ子のschemaと構築関数で保存されたcallbackからcalls辺を追加する', () => {
    const { result } = extract({
      'node_modules/zod/index.d.ts':
        "export * as z from './v4/classic/schemas';",
      'node_modules/zod/v4/classic/schemas.d.ts': `
        export * as coerce from './coerce';
        export interface _ZodType {
          transform(callback: (value: string) => string): ZodType;
          refine(callback: (value: string) => boolean): ZodType;
          pipe(other: ZodType): ZodType;
          or(other: ZodType): ZodType;
          min(n: number): ZodType;
          safeParse(input: unknown): unknown;
          parse(input: unknown): unknown;
        }
        export interface ZodType extends _ZodType {}
        export interface ZodObject<T> extends ZodType {
          shape: T;
          extend<U>(shape: U): ZodObject<T & U>;
        }
        export function string(): ZodType;
        export function array(schema: ZodType): ZodType;
        export function union(schemas: [ZodType, ZodType]): ZodType;
        export function object<T>(shape: T): ZodObject<T>;
      `,
      'node_modules/zod/v4/classic/coerce.d.ts': `
        import type { ZodType } from './schemas';
        export function number(): ZodType;
      `,
      'src/schema.ts': `
        import { z } from 'zod';
        export const named = (value: string) => value;
        export const check = (value: string) => value !== '';
        const nested = z.string().transform(named);
        const viaFactory = (min: number) => z.string()
          .min(min).refine((value) => check(value));
        const base = z.object({
          named: z.array(z.union([z.string(), nested])),
          inline: viaFactory(1),
          coerced: z.coerce.number().min(1),
        });
        export const schema = base.extend({
          extended: z.string().or(nested).pipe(nested),
        });
      `,
      'src/action.ts': `
        import { schema as form } from './schema';
        export const submit = (value: unknown) => form.safeParse(value);
        export const parse = (value: unknown) => form.parse(value);
        export const field = (value: unknown) => form.shape.extended.safeParse(value);
      `,
    });
    expect(result.diagnostics).toEqual([]);
    for (const owner of ['submit', 'parse']) {
      for (const callback of ['named', 'check']) {
        expect(
          hasEdge(
            result.edges,
            `function:src/action.ts#${owner}`,
            `function:src/schema.ts#${callback}`,
            'calls',
          ),
        ).toBe(true);
      }
    }
    expect(
      hasEdge(
        result.edges,
        'function:src/action.ts#field',
        'function:src/schema.ts#named',
        'calls',
      ),
    ).toBe(true);
    // 匿名callback内の呼出は従来どおり所属moduleへ帰属する。
    expect(
      hasEdge(
        result.edges,
        'module:src/schema.ts',
        'function:src/schema.ts#check',
        'calls',
      ),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'module:src/schema.ts',
        'function:src/schema.ts#viaFactory',
        'calls',
      ),
    ).toBe(true);
  });
});

describe('Zodの検証時に実行するparamsの関数', () => {
  const paramsFiles = (schemaSource: string) => ({
    'node_modules/zod/index.d.ts': "export * as z from './v4/classic/schemas';",
    'node_modules/zod/v4/classic/schemas.d.ts': `
      type Params = string | { error?: () => string; message?: string };
      export interface _ZodType {
        refine(callback: (value: string) => boolean, params?: Params): ZodType;
        min(n: number, params?: Params): ZodType;
        safeParse(input: unknown): unknown;
      }
      export interface ZodType extends _ZodType {}
      export function string(): ZodType;
      export function object<T>(shape: T, params?: Params): ZodType;
      export function array(schema: ZodType, params?: Params): ZodType;
      export function union(schemas: [ZodType, ZodType], params?: Params): ZodType;
    `,
    'src/schema.ts': `
      import { z } from 'zod';
      export const helper = () => 'エラー';
      ${schemaSource}
    `,
    'src/action.ts': `
      import { schema } from './schema';
      export const submit = (value: unknown) => schema.safeParse(value);
    `,
  });
  const actionDiagnostics = (schemaSource: string) =>
    extract(paramsFiles(schemaSource))
      .result.diagnostics.filter(
        (diagnostic) => diagnostic.source?.file === 'src/action.ts',
      )
      .map((diagnostic) => diagnostic.code);

  it('文字列のparamsだけならsafeParseを解決する', () => {
    expect(
      actionDiagnostics(
        "export const schema = z.string().min(1, 'エラー').refine((value) => value !== '', 'エラー');",
      ),
    ).toEqual([]);
  });

  it('minのparamsの中の関数があればsafeParseを未解決に残す', () => {
    expect(
      actionDiagnostics(
        'export const schema = z.string().min(1, { error: () => helper() });',
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('refineの第2引数のparamsの中の関数があればsafeParseを未解決に残す', () => {
    expect(
      actionDiagnostics(
        "export const schema = z.string().refine((value) => value !== '', { error: () => helper() });",
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('object・array・unionの文字列のparamsならsafeParseを解決する', () => {
    expect(
      actionDiagnostics(
        "export const schema = z.union([z.object({ a: z.array(z.string(), 'エラー') }, 'エラー'), z.string()], 'エラー');",
      ),
    ).toEqual([]);
  });

  it('objectの第2引数のparamsの中の関数があればsafeParseを未解決に残す', () => {
    expect(
      actionDiagnostics(
        'export const schema = z.object({ a: z.string() }, { error: () => helper() });',
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('arrayの第2引数のparamsの中の関数があればsafeParseを未解決に残す', () => {
    expect(
      actionDiagnostics(
        'export const schema = z.array(z.string(), { error: () => helper() });',
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('unionの第2引数のparamsの中の関数があればsafeParseを未解決に残す', () => {
    expect(
      actionDiagnostics(
        'export const schema = z.union([z.string(), z.string()], { error: () => helper() });',
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('変数で渡したparamsが省略できる関数のプロパティを持てばsafeParseを未解決に残す', () => {
    expect(
      actionDiagnostics(
        'const params: { error?: () => string } = { error: () => helper() }; export const schema = z.string().min(1, params);',
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('変数で渡したparamsが関数のプロパティを持たなければsafeParseを解決する', () => {
    expect(
      actionDiagnostics(
        "const params: { message?: string } = { message: 'エラー' }; export const schema = z.string().min(1, params);",
      ),
    ).toEqual([]);
  });
});

describe('Zodの検証でたどるschemaの書き方', () => {
  const zodFiles = (
    schemaSource: string,
    actionSource = "import { schema } from './schema'; export const submit = (value: unknown) => schema.safeParse(value);",
  ) => ({
    'node_modules/zod/index.d.ts': "export * as z from './v4/classic/schemas';",
    'node_modules/zod/v4/classic/schemas.d.ts': `
      type Params = string | { error?: () => string; message?: string };
      export interface $ZodCheck<T> { _check: T }
      export interface _ZodType {
        transform(callback: (value: string) => string): ZodType;
        refine(callback: (value: string) => unknown, params?: Params): ZodType;
        min(n: number, params?: Params): ZodType;
        check(...checks: ($ZodCheck<unknown> | ((value: unknown) => void))[]): ZodType;
        length(n: number, params?: Params): ZodType;
        positive(params?: Params): ZodType;
        datetime(params?: Params): ZodType;
        safeParse(input: unknown): unknown;
      }
      export interface ZodType extends _ZodType {}
      export interface ZodObject<T> extends ZodType {
        shape: T;
        extend<U>(shape: U): ZodObject<T & U>;
      }
      export function string(): ZodType;
      export function number(): ZodType;
      export function uuid(params?: Params): ZodType;
      export function unknown(): ZodType;
      export function object<T>(shape: T): ZodObject<T>;
      export function refine<T>(fn: (value: T) => unknown, params?: Params): $ZodCheck<T>;
    `,
    'src/schema.ts': `
      import { z } from 'zod';
      export const named = (value: string) => value;
      export const check = (value: unknown) => value !== '';
      export const helper = () => 'エラー';
      ${schemaSource}
    `,
    'src/action.ts': actionSource,
  });
  const read = (schemaSource: string, actionSource?: string) => {
    const { result } = extract(zodFiles(schemaSource, actionSource));
    return {
      codes: result.diagnostics
        .filter((diagnostic) => diagnostic.source?.file === 'src/action.ts')
        .map((diagnostic) => diagnostic.code),
      callsTo: (name: string) =>
        hasEdge(
          result.edges,
          'function:src/action.ts#submit',
          `function:src/schema.ts#${name}`,
          'calls',
        ),
    };
  };

  it('uuid・length・positive・datetime・unknownだけのschemaはsafeParseを解決する', () => {
    expect(
      read(
        'export const schema = z.object({ id: z.uuid(), code: z.string().length(26).datetime({ message: "x" }), count: z.number().positive(), raw: z.unknown() });',
      ).codes,
    ).toEqual([]);
  });

  it('const のobjectの展開の中のcallbackへcalls辺を張る', () => {
    const { codes, callsTo } = read(
      'const page = { name: z.string().transform(named) }; export const schema = z.object({ ...page });',
    );
    expect(codes).toEqual([]);
    expect(callsTo('named')).toBe(true);
  });

  it('展開のあとに続くキーの中のcallbackへもcalls辺を張る', () => {
    const { codes, callsTo } = read(
      'const page = { size: z.number() }; export const schema = z.object({ ...page, name: z.string().transform(named) });',
    );
    expect(codes).toEqual([]);
    expect(callsTo('named')).toBe(true);
  });

  it('構築の式に直接つないだsafeParseでもcallbackへcalls辺を張る', () => {
    const { codes, callsTo } = read(
      'export const unused = 0;',
      "import { z } from 'zod'; import { check } from './schema'; export const submit = (value: unknown) => z.string().refine((item) => check(item)).safeParse(value);",
    );
    expect(codes).toEqual([]);
    expect(callsTo('check')).toBe(true);
  });

  it('callbackの中で値として渡した自作の関数へもcalls辺を張る', () => {
    const { codes, callsTo } = read(
      'const apply = (fn: (value: unknown) => boolean, value: unknown) => fn(value); export const schema = z.string().refine((value) => apply(check, value));',
    );
    expect(codes).toEqual([]);
    expect(callsTo('check')).toBe(true);
  });

  it('三項で選ぶparamsに関数があればsafeParseを未解決に残す', () => {
    expect(
      read(
        'declare const strict: boolean; export const schema = z.string().min(1, strict ? { error: () => helper() } : "x");',
      ).codes,
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('展開する値がletならsafeParseを未解決に残す', () => {
    expect(
      read(
        'let page = { name: z.string().transform(named) }; export const schema = z.object({ ...page });',
      ).codes,
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('checkに渡したz.refineのcallbackへcalls辺を張る', () => {
    const { codes, callsTo } = read(
      'export const schema = z.object({ a: z.string() }).check(z.refine((value) => check(value), { message: "x" }));',
    );
    expect(codes).toEqual([]);
    expect(callsTo('check')).toBe(true);
  });

  it('checkにz.refineでない自作の関数を渡せばsafeParseを未解決に残す', () => {
    expect(
      read(
        'const own = (value: unknown) => { check(value); }; export const schema = z.object({ a: z.string() }).check(own);',
      ).codes,
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('checkのz.refineのparamsに関数があればsafeParseを未解決に残す', () => {
    expect(
      read(
        'export const schema = z.object({ a: z.string() }).check(z.refine((value) => check(value), { error: () => helper() }));',
      ).codes,
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('extendに証明済みのschemaのshapeを渡せばその中のcallbackへcalls辺を張る', () => {
    const { codes, callsTo } = read(
      'const other = z.object({ name: z.string().transform(named) }); export const schema = z.object({ a: z.string() }).extend(other.shape);',
    );
    expect(codes).toEqual([]);
    expect(callsTo('named')).toBe(true);
  });

  it('extendに証明できないshapeを渡せばsafeParseを未解決に残す', () => {
    expect(
      read(
        'declare const other: { shape: { name: ReturnType<typeof z.string> } }; export const schema = z.object({ a: z.string() }).extend(other.shape);',
      ).codes,
    ).toEqual(['UNRESOLVED_CALL']);
  });
});

describe('auth-jsの購読の解除', () => {
  const listenFiles = (subscription: string) => ({
    'node_modules/@supabase/auth-js/index.d.ts': `
      ${subscription}
      export default class GoTrueClient {
        onAuthStateChange(callback: (event: string) => void): { data: { subscription: Subscription } };
      }`,
    'src/listen.ts': `
      import GoTrueClient from '@supabase/auth-js';
      declare const auth: GoTrueClient;
      export const listen = () => {
        const {
          data: { subscription },
        } = auth.onAuthStateChange(() => {});
        return () => {
          subscription.unsubscribe();
        };
      };`,
  });
  const unsubscribeCodes = (subscription: string) =>
    extract(listenFiles(subscription))
      .result.diagnostics.filter(
        (diagnostic) =>
          diagnostic.source?.file === 'src/listen.ts' &&
          diagnostic.source.line === 9,
      )
      .map((diagnostic) => diagnostic.code);

  it('onAuthStateChangeの戻り値の購読のunsubscribeは診断を出さない', () => {
    expect(
      unsubscribeCodes(
        'export interface Subscription { unsubscribe: () => void }',
      ),
    ).toEqual([]);
  });

  it('auth-jsのSubscriptionでないunsubscribeは未解決に残す', () => {
    expect(
      unsubscribeCodes(
        'export type Subscription = { unsubscribe: () => void };',
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });
});

describe('reactのcacheで包んだ関数の呼び出し', () => {
  const cacheFiles = (wrapped: string, react = 'react') => ({
    'node_modules/@types/react/index.d.ts':
      'export declare function cache<T extends Function>(fn: T): T;',
    'node_modules/other-cache/index.d.ts':
      'export declare function cache<T extends Function>(fn: T): T;',
    'src/auth.ts': `
      import { cache } from '${react}';
      ${wrapped}
    `,
    'src/page.ts': `
      import { getAuth } from './auth';
      export const Page = async () => {
        await getAuth('id');
      };
    `,
  });
  const callCodes = (files: Record<string, string>) =>
    extract(files)
      .result.diagnostics.filter(
        (diagnostic) => diagnostic.source?.file === 'src/page.ts',
      )
      .map((diagnostic) => diagnostic.code);

  it('cacheで包んだその場の関数への辺を張る', () => {
    const { result } = extract(
      cacheFiles(
        'export const getAuth = cache(async (id: string) => ({ id }));',
      ),
    );
    const wrapped = result.nodes.find(
      (node) =>
        node.kind === 'function' &&
        node.id.startsWith('function:src/auth.ts#') &&
        node.id !== 'function:src/auth.ts#getAuth',
    );
    expect(
      result.diagnostics.filter(({ source }) => source?.file === 'src/page.ts'),
    ).toEqual([]);
    expect(
      result.edges.some(
        (edge) =>
          edge.from === 'function:src/page.ts#Page' &&
          edge.to === wrapped?.id &&
          edge.kind === 'calls',
      ),
    ).toBe(true);
  });

  it('cacheで包んだ同じプロジェクトの関数への辺を張る', () => {
    const { result } = extract(
      cacheFiles(`
        const load = async (id: string) => ({ id });
        export const getAuth = cache(load);
      `),
    );
    expect(
      hasEdge(
        result.edges,
        'function:src/page.ts#Page',
        'function:src/auth.ts#load',
        'calls',
      ),
    ).toBe(true);
  });

  it('reactでない同名のcacheは未解決に残す', () => {
    expect(
      callCodes(
        cacheFiles(
          'export const getAuth = cache(async (id: string) => ({ id }));',
          'other-cache',
        ),
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('letで受けたcacheの関数は未解決に残す', () => {
    expect(
      callCodes(
        cacheFiles(
          'export let getAuth = cache(async (id: string) => ({ id }));',
        ),
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });
});

const trustedCallTypes = {
  'lib.d.ts': `/// <reference no-default-lib="true"/>
interface Event { preventDefault(): void; stopPropagation(): void }
interface Element {}
interface HTMLOrSVGElement { focus(): void; blur(): void }
interface HTMLElement extends Element, HTMLOrSVGElement {}
declare var HTMLElement: { prototype: HTMLElement; new (): HTMLElement };
interface HTMLInputElement extends HTMLElement { value: string }
declare var HTMLInputElement: { prototype: HTMLInputElement; new (): HTMLInputElement };
interface SVGElement extends Element, HTMLOrSVGElement {}
declare var SVGElement: { prototype: SVGElement; new (): SVGElement };
interface SVGSVGElement extends SVGElement { viewBox: string }
declare var SVGSVGElement: { prototype: SVGSVGElement; new (): SVGSVGElement };
type Pick<T, K extends keyof T> = { [P in K]: T[P] };`,
  'node_modules/@types/react/global.d.ts': `
interface HTMLElement extends Element {}
interface HTMLInputElement extends HTMLElement {}
interface SVGElement extends Element {}
interface SVGSVGElement extends SVGElement {}`,
  'node_modules/@types/react/index.d.ts': `/// <reference path="global.d.ts" />
export interface BaseSyntheticEvent { preventDefault(): void; stopPropagation(): void }
export interface FormEvent extends BaseSyntheticEvent {}
export interface RefObject<T> { current: T | null }
export declare function useState<T>(initial: T | (() => T)): [T, (next: T | ((previous: T) => T)) => void];
export declare function useOptimistic<S, A>(state: S, reducer: (state: S, action: A) => S): [S, (action: A) => void];
export declare function useRef<T>(initial: T | null): RefObject<T>;
export declare function useImperativeHandle<T>(ref: RefObject<T>, create: () => T): void;`,
};

const externalTypes = {
  'lib.d.ts': `/// <reference no-default-lib="true"/>
interface Body {
  arrayBuffer(): object; blob(): object; formData(): object; json(): unknown; text(): string;
}
interface Request extends Body {}
interface Response extends Body {}
declare var Request: { new (): Request };
declare var Response: { new (): Response };`,
  'node_modules/ts-pattern/index.d.ts': `
export interface Match {
  with(pattern: string, handler: () => number): Match;
  when(predicate: () => boolean, handler: () => number): Match;
  otherwise(handler: () => number): number;
  exhaustive(): number;
  run(): number;
}
export function match(value: string): Match;`,
  'node_modules/@tanstack/react-query/index.d.ts': `
export class QueryClient {
  cancelQueries(filters: object): void;
  setQueriesData(filters: object, updater: number | ((data: number) => number)): void;
  fetchQuery(filters: object): void;
}
export interface QueryResult { refetch(): void; fetchNextPage(): void }`,
  'node_modules/@cloudflare/workers-types/index.d.ts': `
declare abstract class R2Bucket {
  put(key: string, value: string): void;
  get(key: string): object;
  delete(key: string): void;
  head(key: string): object;
  list(): object;
}`,
  'node_modules/@opennextjs/cloudflare/index.d.ts': `
export function getCloudflareContext(): { env: { BUCKET: R2Bucket } };`,
  'node_modules/ramda/index.d.ts':
    'export function isNil(value: unknown): boolean;',
  'node_modules/next/server.d.ts': `
export class RequestCookies { getAll(): object; set(name: string, value: string): void }
export class ResponseCookies { set(name: string, value: string): void }
export class NextURL { clone(): NextURL }
export class NextRequest extends Request { cookies: RequestCookies; nextUrl: NextURL }
export class NextResponse extends Response { cookies: ResponseCookies }`,
  'node_modules/next/dist/client/link.d.ts': `
type OnNavigateEventHandler = (event: { preventDefault: () => void }) => void;
export interface LinkProps { onNavigate: OnNavigateEventHandler }`,
};

const mergedFetchLibrary = {
  ...externalTypes,
  'lib.d.ts': `${externalTypes['lib.d.ts']}
interface Promise<T> { then<U>(onfulfilled: (value: T) => U): Promise<U> }
declare var onmessage: unknown;
declare function fetch(url: string): Promise<Response>;`,
  'node_modules/undici-types/index.d.ts': `
export class Request { formData(): object }
export class Response { json(): unknown }`,
  'node_modules/@cloudflare/workers-types/index.d.ts': `${externalTypes['node_modules/@cloudflare/workers-types/index.d.ts']}
declare abstract class Body { formData(): object; json<T>(): T }`,
  'node_modules/@types/node/web-globals/fetch.d.ts': `
import type * as undici from 'undici-types';
type NodeRequest = typeof globalThis extends { onmessage: unknown } ? {} : undici.Request;
type NodeResponse = typeof globalThis extends { onmessage: unknown } ? {} : undici.Response;
declare global {
  interface Request extends NodeRequest {}
  interface Response extends NodeResponse {}
}`,
};

const domLibrary = {
  ...externalTypes,
  'lib.d.ts': `${externalTypes['lib.d.ts']}
interface Node { contains(node: Node): boolean }
interface ParentNode { querySelector(selector: string): Element; querySelectorAll(selector: string): object }
interface NonElementParentNode { getElementById(id: string): HTMLElement }
interface Document extends Node, ParentNode, NonElementParentNode {}
interface Element extends Node, ParentNode {
  getAttribute(name: string): string; hasAttribute(name: string): boolean;
  getBoundingClientRect(): { top: number }; closest(selector: string): Element;
  matches(selector: string): boolean; scrollIntoView(options?: object): void;
  scrollTo(options: object): void; scrollBy(x: number, y: number): void;
  addEventListener(type: string, callback: () => void): void;
}
interface HTMLOrSVGElement { focus(options?: object): void; blur(): void }
interface HTMLElement extends Element, HTMLOrSVGElement { click(): void }
interface Location { assign(url: string): void }
interface Window { getComputedStyle(el: Element): object; location: Location; scrollTo(x: number, y: number): void }
declare var document: Document;
declare var window: Window;
declare function getComputedStyle(el: Element): object;`,
};

describe('実宣言で確認できる外部の呼出', () => {
  it('NodeのFetch型が併合されていても標準Bodyの実宣言を通す', () => {
    const { result } = extract({
      ...mergedFetchLibrary,
      'src/entry.ts': `
import type { NextRequest } from 'next/server';
export async function run(request: NextRequest, fetcher: typeof fetch) {
  request.formData();
  const response = await fetcher('/');
  response.json();
}`,
    });
    // fetcher自身の供給元は不明なまま、formDataとjsonだけを解く。
    expect(
      result.diagnostics.map(({ source, code }) => [source?.line, code]),
    ).toEqual([[5, 'UNRESOLVED_CALL']]);
  });

  it('標準DOMの読み取りとスクロール・フォーカスを通す', () => {
    const { result } = extract({
      ...domLibrary,
      'src/entry.ts': `
export function run(id: string, root: HTMLElement) {
  const el = document.getElementById(id);
  document.querySelector('a'); document.querySelectorAll('a');
  el.getAttribute('tabindex'); el.hasAttribute('tabindex'); el.getBoundingClientRect();
  getComputedStyle(el); window.getComputedStyle(el);
  el.closest('a'); el.matches('a'); el.contains(root);
  el.focus({ preventScroll: true }); el.blur(); el.scrollIntoView({ behavior: 'smooth' });
  root.scrollTo({ top: 0 }); root.scrollBy(0, 1); window.scrollTo(0, 1);
}`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.edges.filter(({ kind }) => kind === 'calls')).toEqual([]);
  });

  // 標準 lib だけに宣言がある呼び出し（click など）は、core では前から外部の実装として扱う（dependencyProvenance.ts）。
  // 許可リストで残す反例は UI 側（callbackPureCalls.test.ts）で確かめる。
  it('自作のscrollIntoViewは未解決に残す', () => {
    const { result } = extract({
      ...domLibrary,
      'src/entry.ts': `declare class CustomElement { scrollIntoView(options: object): void }
export function run(el: CustomElement) { el.scrollIntoView({}); }`,
    });
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'UNRESOLVED_CALL',
    ]);
  });

  it('別ファイルのenvプロパティへの書き込みがあればR2を未解決に残す', () => {
    const { result } = extract({
      ...externalTypes,
      'src/entry.ts': `
import { getCloudflareContext } from '@opennextjs/cloudflare';
type Env = { BUCKET: R2Bucket };
export function run() {
  const { env } = getCloudflareContext();
  const bucket = (env as Env).BUCKET;
  bucket.put('key', 'value');
}`,
      'src/mutate.ts': `import { getCloudflareContext } from '@opennextjs/cloudflare';
export function change(bucket: R2Bucket) { const { env } = getCloudflareContext(); env.BUCKET = bucket; }`,
    });
    expect(
      result.diagnostics.map(({ source, code }) => [
        source?.file,
        source?.line,
        code,
      ]),
    ).toEqual([['src/entry.ts', 7, 'UNRESOLVED_CALL']]);
  });

  it('ts-pattern・QueryClient・標準のBodyとNextの型の呼出には辺も診断も足さない', () => {
    const { result } = extract({
      ...externalTypes,
      'src/entry.ts': `
import { match } from 'ts-pattern';
import type { QueryClient } from '@tanstack/react-query';
import type { NextRequest, NextResponse } from 'next/server';
import type { LinkProps } from 'next/dist/client/link';
export function run(value: string, client: QueryClient, request: NextRequest, response: NextResponse) {
  match(value).with('a', () => 1).when(() => true, () => 2).exhaustive();
  match(value).with('a', () => 1).otherwise(() => 2);
  match(value).with('a', () => 1).run();
  client.cancelQueries({});
  client.setQueriesData({}, data => data + 1);
  client.setQueriesData({}, 1);
  request.formData();
  response.json(); response.arrayBuffer(); response.blob(); response.text();
  request.cookies.getAll(); request.cookies.set('a', 'b'); response.cookies.set('a', 'b');
  request.nextUrl.clone();
}
export const onNavigate: LinkProps['onNavigate'] = event => event.preventDefault();`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.edges.filter(({ kind }) => kind === 'calls')).toEqual([]);
  });

  it('envからローカル関数とconstを経たR2バケットを通し、関数への辺を保つ', () => {
    const { result } = extract({
      ...externalTypes,
      'src/entry.ts': `
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';
type Env = { BUCKET: R2Bucket };
const getBucket = () => {
  const { env } = getCloudflareContext();
  const bucket = (env as Env).BUCKET;
  if (isNil(bucket)) throw 'missing';
  return bucket;
};
export function run() {
  const bucket = getBucket();
  bucket.put('key', 'value'); bucket.delete('key'); bucket.get('key');
  getBucket().head('key'); getBucket().list();
  (getCloudflareContext().env as Env).BUCKET.put('key', 'value');
}`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges.filter(({ kind }) => kind === 'calls').map(({ to }) => to),
    ).toEqual([
      'function:src/entry.ts#getBucket',
      'function:src/entry.ts#getBucket',
      'function:src/entry.ts#getBucket',
    ]);
  });

  it.each([
    [
      '自作match',
      `import { match } from './fake';`,
      '',
      `match('a').with('a', () => 1).run();`,
    ],
    [
      '名前付きhandler',
      `import { match } from 'ts-pattern'; declare const handler: () => number;`,
      '',
      `match('a').with('a', () => 1).with('b', handler);`,
    ],
    [
      'optional chain',
      `import { match } from 'ts-pattern';`,
      '',
      `match('a').with('a', () => 1)?.run();`,
    ],
    [
      'spread',
      `import { match } from 'ts-pattern';`,
      '',
      `match('a').with('a', () => 1).run(...([] as []));`,
    ],
    [
      '自作QueryClient',
      `declare class QueryClient { cancelQueries(filters: object): void }`,
      'client: QueryClient',
      `client.cancelQueries({});`,
    ],
    [
      '名前付きupdater',
      `import type { QueryClient } from '@tanstack/react-query'; declare const updater: (data: number) => number;`,
      'client: QueryClient',
      `client.setQueriesData({}, updater);`,
    ],
    [
      '取得を実行するQueryClient',
      `import type { QueryClient } from '@tanstack/react-query';`,
      'client: QueryClient',
      `client.fetchQuery({});`,
    ],
    [
      'refetch',
      `import type { QueryResult } from '@tanstack/react-query';`,
      'query: QueryResult',
      `query.refetch();`,
    ],
    [
      'fetchNextPage',
      `import type { QueryResult } from '@tanstack/react-query';`,
      'query: QueryResult',
      `query.fetchNextPage();`,
    ],
    ['供給元が不明なfetcher', '', 'fetcher: () => void', `fetcher();`],
    [
      '自作Body',
      `declare class Body { formData(): object }`,
      'request: Body',
      `request.formData();`,
    ],
    [
      '自作cookies',
      `declare class RequestCookies { set(name: string, value: string): void }`,
      'request: { cookies: RequestCookies }',
      `request.cookies.set('a', 'b');`,
    ],
  ])('%sを未解決に残す', (_case, declaration, parameters, operation) => {
    const { result } = extract({
      ...externalTypes,
      'src/fake.ts': `import { match as realMatch } from 'ts-pattern'; export function match(value: string) { return realMatch(value); }`,
      'src/entry.ts': `${declaration}
export function run(${parameters}) {
  ${operation}
}`,
    });
    expect(
      result.diagnostics.filter(
        ({ source, code }) =>
          source?.file === 'src/entry.ts' && code === 'UNRESOLVED_CALL',
      ),
    ).toHaveLength(1);
  });

  it.each([
    ['引数のバケット', '', 'supplied'],
    [
      '再代入したバケット',
      'let bucket = getBucket(); bucket = getBucket();',
      'bucket',
    ],
    [
      '自作getCloudflareContext',
      'const { env } = fakeContext(); const bucket = (env as Env).BUCKET;',
      'bucket',
    ],
    [
      '出所が不明なreturn',
      'const chooseBucket = () => { if (flag) return getBucket(); return supplied; };',
      'chooseBucket()',
    ],
    [
      'envの書き換え',
      'const { env } = getCloudflareContext(); env.BUCKET = supplied; const bucket = (env as Env).BUCKET;',
      'bucket',
    ],
    [
      'バケットのメソッドの書き換え',
      'const bucket = getBucket(); bucket.put = supplied.put;',
      'bucket',
    ],
    ['anyを経た値', 'const bucket = getBucket() as any as R2Bucket;', 'bucket'],
    [
      'unknownを経た値',
      'const bucket = getBucket() as unknown as R2Bucket;',
      'bucket',
    ],
    [
      'unknownを経たenv',
      'const { env } = getCloudflareContext(); const bucket = (env as unknown as Env).BUCKET;',
      'bucket',
    ],
    [
      '直接取得したenvの書き換え',
      'getCloudflareContext().env.BUCKET = supplied; const bucket = getBucket();',
      'bucket',
    ],
    [
      '別の分割代入で取得したenvの書き換え',
      'const { env: anotherEnv } = getCloudflareContext(); anotherEnv.BUCKET = supplied; const bucket = getBucket();',
      'bucket',
    ],
    [
      'envを引数で渡す',
      'const { env } = getCloudflareContext(); consume(env); const bucket = getBucket();',
      'bucket',
    ],
    [
      'contextを引数で渡す',
      'consume(getCloudflareContext()); const bucket = getBucket();',
      'bucket',
    ],
  ])('%sのR2メソッドを未解決に残す', (_case, declaration, receiver) => {
    const { result } = extract({
      ...externalTypes,
      'src/fake.ts': `import { getCloudflareContext as realContext } from '@opennextjs/cloudflare'; export function getCloudflareContext() { return realContext(); }`,
      'src/entry.ts': `
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { getCloudflareContext as fakeContext } from './fake';
type Env = { BUCKET: R2Bucket }; declare function consume(value: object): void;
const getBucket = () => { const { env } = getCloudflareContext(); return (env as Env).BUCKET; };
export function run(supplied: R2Bucket, flag: boolean) {
  ${declaration}
  ${receiver}.put('key', 'value');
}`,
    });
    expect(
      result.diagnostics.filter(
        ({ source, code }) =>
          source?.file === 'src/entry.ts' &&
          source.line === 8 &&
          code === 'UNRESOLVED_CALL',
      ),
    ).toHaveLength(1);
  });
});

describe('extractDependencies', () => {
  it('データ配列のmapで呼ぶ関数要素の実装が不明なら未解決を保持する', () => {
    const { result } = extract({
      'lib.d.ts': readFileSync(
        join(process.cwd(), 'node_modules/typescript/lib/lib.es5.d.ts'),
        'utf8',
      ),
      'src/invoke.ts': `
        export function invoke(items: readonly (() => void)[]) {
          return items.map((item) => item());
        }
      `,
    });
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'UNRESOLVED_CALL',
    ]);
    expect(
      hasEdge(
        result.edges,
        'function:src/invoke.ts#invoke',
        'module:src/invoke.ts',
        'unresolved',
      ),
    ).toBe(true);
  });

  it('括弧で包んだcallbackのmapでも、mapを実行する関数に未解決を残す', () => {
    const { result } = extract({
      'lib.d.ts': readFileSync(
        join(process.cwd(), 'node_modules/typescript/lib/lib.es5.d.ts'),
        'utf8',
      ),
      'src/invoke.ts': `
        export function invoke(items: readonly (() => void)[]) {
          return items.map(((item) => item()));
        }
      `,
    });
    expect(
      hasEdge(
        result.edges,
        'function:src/invoke.ts#invoke',
        'module:src/invoke.ts',
        'unresolved',
      ),
    ).toBe(true);
  });

  it('省略できる配列のmapでも、mapを実行する関数に未解決を残す', () => {
    const { result } = extract({
      'lib.d.ts': readFileSync(
        join(process.cwd(), 'node_modules/typescript/lib/lib.es5.d.ts'),
        'utf8',
      ),
      'src/invoke.ts': `
        export function invoke(items?: readonly (() => void)[]) {
          return items?.map((item) => item());
        }
      `,
    });
    expect(
      hasEdge(
        result.edges,
        'function:src/invoke.ts#invoke',
        'module:src/invoke.ts',
        'unresolved',
      ),
    ).toBe(true);
  });

  it('関数のobject戻り値のメンバーへ直接・分割代入・awaitのcalls辺を作る', () => {
    const { result } = extract({
      'src/factory.ts': `
        export function createDraft() {
          const revert = () => {};
          return { revert, apply: () => {} };
        }
        export async function createAsyncDraft() { return { discard: () => {} }; }
      `,
      'src/page.ts': `
        import { createDraft, createAsyncDraft } from './factory';
        export function direct() { createDraft().revert(); }
        export function destructured() { const { apply } = createDraft(); apply(); }
        export function stored() { const draft = createDraft(); draft.apply(); }
        export async function awaited() { const { discard } = await createAsyncDraft(); discard(); }
      `,
    });
    for (const [caller, target] of [
      ['direct', 'createDraft/revert'],
      ['destructured', 'createDraft/apply'],
      ['stored', 'createDraft/apply'],
      ['awaited', 'createAsyncDraft/discard'],
    ]) {
      expect(
        hasEdge(
          result.edges,
          `function:src/page.ts#${caller}`,
          `function:src/factory.ts#${target}`,
          'calls',
        ),
      ).toBe(true);
    }
    expect(result.diagnostics).toEqual([]);
  });

  it('factoryのメンバーがReactのuseCallbackで定義された関数でもcalls辺を作る', () => {
    const { result } = extract({
      'node_modules/react/index.d.ts':
        'export function useCallback<T>(callback: T, deps: readonly unknown[]): T;',
      'src/factory.ts': `
        import { useCallback } from 'react';
        function save() {}
        export function createDraft() {
          const revert = useCallback(() => save(), []);
          return { revert };
        }
      `,
      'src/page.ts': `import { createDraft } from './factory';
        export function run() { createDraft().revert(); }`,
    });
    const callback =
      'function:src/factory.ts#createDraft/callback:useCallback:revert';
    expect(
      hasEdge(result.edges, 'function:src/page.ts#run', callback, 'calls'),
    ).toBe(true);
    expect(
      hasEdge(result.edges, callback, 'function:src/factory.ts#save', 'calls'),
    ).toBe(true);
    expect(result.diagnostics).toEqual([]);
  });

  it.each([
    [
      'if (true) return {}; return { revert: () => {} };',
      'factory().revert();',
      '',
    ],
    ['return { ...{}, revert: () => {} };', 'factory().revert();', ''],
    ['return { ["revert"]: () => {} };', 'factory().revert();', ''],
    [
      'return { revert: () => {} };',
      'let { revert } = factory(); revert();',
      '',
    ],
    ['return { revert: () => {} };', 'factory().revert();', 'async'],
  ])('確定できないobjectメンバーは呼び出し位置の診断を残す: %s', (body, usage, modifier) => {
    const { result } = extract({
      'src/page.ts': `${modifier} function factory() { ${body} }
        export function run() { ${usage} }`,
    });
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'UNRESOLVED_CALL',
    ]);
    expect(
      result.edges.some(
        ({ from, to, kind }) =>
          kind === 'calls' &&
          from === 'function:src/page.ts#run' &&
          to.includes('factory/revert'),
      ),
    ).toBe(false);
  });

  it.each([
    [
      '型専用import',
      `import type { save } from './actions';
        export function factory() { return { revert: save }; }`,
    ],
    [
      '戻り値の実装識別子の再代入',
      `import { save } from './actions';
        const revert = () => save();
        revert = () => {};
        export function factory() { return { revert }; }`,
    ],
    [
      '実装識別子の循環',
      `const first = second; const second = first;
        export function factory() { return { revert: first }; }`,
    ],
  ])('%sのfactoryメンバーの呼び出しはcalls辺を増やさない', (_name, source) => {
    const { result } = extract({
      'src/actions.ts': 'export function save() {}',
      'src/factory.ts': source,
      'src/page.ts': `import { factory } from './factory';
        export function run() { factory().revert(); }`,
    });
    expect(
      result.edges
        .filter(
          ({ from, kind }) =>
            from === 'function:src/page.ts#run' && kind === 'calls',
        )
        .map(({ to }) => to),
    ).toEqual(['function:src/factory.ts#factory']);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'UNRESOLVED_CALL',
        anchor: expect.objectContaining({
          ownerId: 'function:src/page.ts#run',
        }),
      }),
    ]);
  });

  it('propsの関数呼出を全JSX供給元のcalls辺にする', () => {
    const { result } = extract({
      'src/child.tsx': `
        type Props = {
          onLogout: () => void;
          onOptimisticSave: (value: string) => void;
          onChange: (value: { mine: boolean }) => void;
          actions: { onSave: () => void };
        };
        export function Child({ onLogout, onOptimisticSave, onChange, actions }: Props) {
          onLogout();
          onOptimisticSave('saved');
          const mine = true;
          onChange({ mine });
          actions.onSave();
          return <div />;
        }
        export function Nested(props: { actions: Props['actions'] }) {
          props.actions.onSave();
          return <div />;
        }
      `,
      'src/actions.ts': `
        export function logout() {}
        export function save(value: string) {}
        export function change(value: { mine: boolean }) {}
        export function commit() {}
      `,
      'src/first.tsx': `
        import { Child, Nested } from './child';
        import { logout, save, change, commit } from './actions';
        export function First() {
          return <><Child onLogout={logout} onOptimisticSave={save}
            onChange={change} actions={{ onSave: commit }} />
            <Nested actions={{ onSave: commit }} /></>;
        }
      `,
      'src/second.tsx': `
        import { Child } from './child';
        const leave = () => {};
        const update = (value: string) => {};
        const filter = (value: { mine: boolean }) => {};
        const commit = () => {};
        export const Second = () => <Child onLogout={leave}
          onOptimisticSave={update} onChange={filter} actions={{ onSave: commit }} />;
      `,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges
        .filter(
          ({ from, kind }) =>
            from === 'function:src/child.tsx#Child' && kind === 'calls',
        )
        .map(({ to }) => to)
        .sort(),
    ).toEqual([
      'function:src/actions.ts#change',
      'function:src/actions.ts#commit',
      'function:src/actions.ts#logout',
      'function:src/actions.ts#save',
      'function:src/second.tsx#commit',
      'function:src/second.tsx#filter',
      'function:src/second.tsx#leave',
      'function:src/second.tsx#update',
    ]);
    expect(
      hasEdge(
        result.edges,
        'function:src/child.tsx#Nested',
        'function:src/actions.ts#commit',
        'calls',
      ),
    ).toBe(true);
  });

  it('その場のpropsコールバックの関数ノードと本文のcalls辺を保持する', () => {
    const { result } = extract({
      'src/child.tsx': `export function Child({ onSave }: { onSave: () => void }) {
        onSave();
        return <div />;
      }`,
      'src/host.tsx': `import { Child } from './child';
        function save() {}
        export function Host() { return <Child onSave={() => save()} />; }`,
    });
    expect(result.diagnostics).toEqual([]);
    const callback = result.edges.find(
      ({ from, kind }) =>
        from === 'function:src/child.tsx#Child' && kind === 'calls',
    )?.to;
    if (isNil(callback)) throw new Error('コールバックへの辺がありません。');
    expect(
      result.nodes.some(
        ({ id, kind }) => id === callback && kind === 'function',
      ),
    ).toBe(true);
    expect(
      hasEdge(result.edges, 'function:src/host.tsx#Host', callback, 'contains'),
    ).toBe(true);
    expect(
      hasEdge(result.edges, callback, 'function:src/host.tsx#save', 'calls'),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'module:src/host.tsx',
        'function:src/host.tsx#save',
        'calls',
      ),
    ).toBe(true);
  });

  it('信頼できる状態更新関数だけを受け取るprops呼出では診断とcalls辺を作らない', () => {
    const { result } = extract({
      ...trustedCallTypes,
      'src/child.tsx': `
        export function Child({ onChange }: { onChange: (next: number) => void }) {
          const handleChange = () => onChange(1);
          return <button onClick={handleChange} />;
        }`,
      'src/host.tsx': `import { useState } from 'react';
        import { Child } from './child';
        export function Host() {
          const [value, setValue] = useState(0);
          return <Child onChange={setValue} />;
        }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges.filter(
        ({ from, kind }) =>
          from === 'function:src/child.tsx#Child/handleChange' &&
          kind === 'calls',
      ),
    ).toEqual([]);
  });

  it('供給元が1つでも未解決なら既知のpropsコールバックの辺も作らない', () => {
    const { result } = extract({
      'src/child.tsx': `export function Child({ onSave }: { onSave: () => void }) {
        onSave();
        return <div />;
      }`,
      'src/host.tsx': `import { Child } from './child';
        function save() {}
        declare const unknownCallback: () => void;
        export function Host() {
          return <><Child onSave={() => save()} />
            <Child onSave={unknownCallback} /></>;
        }`,
    });
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'UNRESOLVED_CALL',
    ]);
    expect(
      result.edges.filter(
        ({ from, kind }) =>
          from === 'function:src/child.tsx#Child' && kind === 'calls',
      ),
    ).toEqual([]);
    expect(result.nodes.some(({ id }) => id.includes('callback:prop:'))).toBe(
      false,
    );
  });

  it('省略されたpropsと供給元のない部品では辺も診断も作らない', () => {
    const { result } = extract({
      'src/child.tsx': `type Props = { onSave?: () => void };
        export function Child({ onSave }: Props) {
          onSave?.();
          return <div />;
        }
        export function Unmounted({ onSave }: Props) {
          onSave?.();
          return <div />;
        }`,
      'src/host.tsx': `import { Child } from './child';
        export function Host() { return <Child />; }`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges.filter(
        ({ from }) =>
          from === 'function:src/child.tsx#Child' ||
          from === 'function:src/child.tsx#Unmounted',
      ),
    ).toEqual([]);
  });

  it('module・関数・依存先を保持し、全edgeの端点が実在する', () => {
    const { context, result } = extract();
    expect(result.nodes.filter((node) => node.kind === 'module')).toHaveLength(
      context.files.length,
    );
    expect(() =>
      inventorySchema.parse({
        schemaVersion: 2,
        extractorVersion: '2',
        surfaceAnalysis: {
          sites: [],
          bindings: [],
          diagnostics: [],
          storyReferences: [],
        },
        source: context.manifest,
        ...result,
      }),
    ).not.toThrow();
    expect(
      hasEdge(
        result.edges,
        'module:src/entry.ts',
        'function:src/entry.ts#run',
        'contains',
      ),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'function:src/entry.ts#run',
        'function:src/entry.ts#run/child',
        'contains',
      ),
    ).toBe(true);
  });

  it('value import・re-export・local aliasを解決し、型専用の参照を除く', () => {
    const { result } = extract();
    for (const target of ['mixed', 'impl', 'mixedValue', 'sideEffect'])
      expect(
        hasEdge(
          result.edges,
          'module:src/entry.ts',
          `module:src/${target}.ts`,
          'imports',
        ),
      ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'module:src/mixed.ts',
        'module:src/impl.ts',
        'exports',
      ),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'module:src/entry.ts',
        'function:src/entry.ts#local',
        'exports',
      ),
    ).toBe(true);
    expect(result.edges.some((edge) => edge.to === 'module:src/types.ts')).toBe(
      false,
    );
    for (const name of ['first', 'second'])
      expect(
        hasEdge(
          result.edges,
          'function:src/entry.ts#run',
          `function:src/impl.ts#${name}`,
          'calls',
        ),
      ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'function:src/entry.ts#run/child',
        'function:src/impl.ts#first',
        'calls',
      ),
    ).toBe(true);
  });

  it('SDK宣言からasync wrapper越しのtable/RPCとmethod aliasを識別する', () => {
    const { result } = extract();
    expect(
      result.nodes
        .filter((node) => node.kind === 'table' || node.kind === 'rpc')
        .map((node) => node.id),
    ).toEqual([
      'rpc:alias_rpc',
      'rpc:replace_items',
      'table:public_only',
      'table:users',
    ]);
    expect(
      hasEdge(
        result.edges,
        'function:src/data.ts#fetchData',
        'table:users',
        'uses',
      ),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'function:src/data.ts#fetchData',
        'rpc:replace_items',
        'uses',
      ),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'function:src/data.ts#fetchData',
        'function:src/db.ts#createDbClient',
        'calls',
      ),
    ).toBe(true);
  });

  it('Array.fromとlocal同名methodをDB扱いせず、同じファイルのconst objectのメソッドへ結ぶ', () => {
    const { result } = extract();
    expect(result.nodes.some((node) => node.id.includes('not_database'))).toBe(
      false,
    );
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/fake.ts')
        .map((item) => item.code),
    ).toEqual([]);
    expect(
      result.edges
        .filter(
          (edge) =>
            edge.from === 'function:src/fake.ts#unrelated' &&
            edge.kind === 'calls',
        )
        .map((edge) => edge.to),
    ).toEqual([
      'function:src/fake.ts#fake/from',
      'function:src/fake.ts#fake/rpc',
    ]);
  });
  it('既知DBの動的targetは診断し、所属moduleへの保守的依存を残す', () => {
    const { result } = extract();
    expect(
      result.diagnostics.filter((item) => item.code === 'UNRESOLVED_DB_TARGET'),
    ).toHaveLength(2);
    expect(
      hasEdge(
        result.edges,
        'function:src/data.ts#fetchData',
        'module:src/data.ts',
        'unresolved',
      ),
    ).toBe(true);
    expect(
      result.nodes.some(
        (node) => node.id === 'table:target' || node.id === 'rpc:target',
      ),
    ).toBe(false);
  });

  it('public以外のschemaをalias・wrapper越しに診断し同名public tableへ統合しない', () => {
    const { result } = extract();
    expect(
      result.diagnostics.filter((item) => item.code === 'UNRESOLVED_DB_SCHEMA'),
    ).toHaveLength(2);
    expect(
      result.nodes.some(
        (node) => node.id === 'table:same' || node.id === 'rpc:other_only',
      ),
    ).toBe(false);
    expect(
      hasEdge(
        result.edges,
        'function:src/schema.ts#schemaAlias',
        'module:src/schema.ts',
        'unresolved',
      ),
    ).toBe(true);
  });

  it('動的local call・外部型のcallback・未解決importを確定扱いしない', () => {
    const { result } = extract();
    const callbacks = result.diagnostics.filter(
      (item) => item.source?.file === 'src/callbacks.ts',
    );
    expect(callbacks).toHaveLength(5);
    expect(callbacks.every((item) => item.code === 'UNRESOLVED_CALL')).toBe(
      true,
    );
    expect(
      result.diagnostics.filter(
        (item) =>
          item.source?.file === 'src/dynamic.ts' &&
          item.code === 'UNRESOLVED_CALL',
      ),
    ).toHaveLength(3);
    expect(
      result.diagnostics.filter(
        (item) =>
          item.source?.file === 'src/dynamic.ts' &&
          item.code === 'UNRESOLVED_IMPORT',
      ),
    ).toHaveLength(2);
    expect(
      result.edges.filter(
        (edge) =>
          edge.from === 'function:src/dynamic.ts#mutable' &&
          edge.kind === 'calls',
      ),
    ).toEqual([]);
  });

  it('非公開の補助関数に直接渡した関数の依存を記録する', () => {
    const { result } = extract({
      'src/actions.ts': `
        'use server';
        export async function save() {}
        export async function discard() {}
      `,
      'src/entry.ts': `
        import { save, discard } from './actions';
        function run(callback: () => Promise<void>) { return callback(); }
        export function first() { return run(() => save()); }
        export function second() { return run(function () { return discard(); }); }
      `,
    });
    expect(result.diagnostics).toEqual([]);
    const calls = result.edges.filter(({ kind }) => kind === 'calls');
    expect(
      calls.filter(({ from }) => from === 'function:src/entry.ts#run'),
    ).toEqual([]);
    expect(calls.map(({ to }) => to)).toEqual(
      expect.arrayContaining([
        'function:src/actions.ts#save',
        'function:src/actions.ts#discard',
      ]),
    );
  });

  it.each([
    ['識別子', "import { save } from './actions';", 'save'],
    ['プロパティ参照', "import * as actions from './actions';", 'actions.save'],
  ])('コールバックに%sで渡すActionの依存を記録する', (_name, imports, action) => {
    const { result } = extract({
      'src/actions.ts': `'use server'; export async function save() {}`,
      'src/entry.ts': `
        ${imports}
        function run(callback: (action: typeof ${action}) => void) {
          callback(${action});
        }
        export function first() { run(() => {}); }
      `,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      hasEdge(
        result.edges,
        'function:src/entry.ts#run',
        'module:src/actions.ts',
        'unresolved',
      ),
    ).toBe(true);
  });

  it('公開された補助関数の引数呼び出しは未解決の依存として記録する', () => {
    const { result } = extract({
      'src/entry.ts': `
        export function run(callback: () => void) { callback(); }
        export function first() { run(() => {}); }
      `,
    });
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'UNRESOLVED_CALL',
    ]);
    expect(
      hasEdge(
        result.edges,
        'function:src/entry.ts#run',
        'module:src/entry.ts',
        'unresolved',
      ),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'function:src/entry.ts#first',
        'function:src/entry.ts#run',
        'calls',
      ),
    ).toBe(true);
  });

  it('別ファイルから渡されたすべての関数へのcalls辺を記録する', () => {
    const { result } = extract({
      'src/run.ts': `export function run(callback: () => void) { callback(); }`,
      'src/actions.ts': `export function save() {}`,
      'src/first.ts': `import { run } from './run';
        import { save as performSave } from './actions';
        run(performSave);`,
      'src/second.ts': `import { run as invoke } from './run';
        const discard = () => {};
        invoke(discard);`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges
        .filter(
          ({ from, kind }) =>
            from === 'function:src/run.ts#run' && kind === 'calls',
        )
        .map(({ to }) => to)
        .sort(),
    ).toEqual([
      'function:src/actions.ts#save',
      'function:src/second.ts#discard',
    ]);
  });

  it('分割代入の引数から同じプロジェクトの関数へcalls辺を記録する', () => {
    const { result } = extract({
      'src/hook.ts': `export const useInput = ({ onChange }: { onChange: (value: string) => void }) => {
        const handleChange = (value: string) => onChange(value);
        return { handleChange };
      };`,
      'src/first.ts': `import { useInput } from './hook';
        function save(value: string) {}
        useInput({ onChange: save });`,
      'src/second.ts': `import { useInput } from './hook';
        function onChange(value: string) {}
        useInput({ onChange });`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges
        .filter(
          ({ from, kind }) =>
            from === 'function:src/hook.ts#useInput/handleChange' &&
            kind === 'calls',
        )
        .map(({ to }) => to)
        .sort(),
    ).toEqual([
      'function:src/first.ts#save',
      'function:src/second.ts#onChange',
    ]);
  });

  it('別ファイルでその場に書いた関数の本文への依存も保持する', () => {
    const { result } = extract({
      'src/run.ts': `export function run(callback: () => void) { callback(); }`,
      'src/first.ts': `import { run } from './run';
        function save() {}
        run(() => save());`,
    });
    expect(result.diagnostics).toEqual([]);
    const callback = result.edges.find(
      ({ from, kind }) =>
        from === 'function:src/run.ts#run' && kind === 'calls',
    )?.to;
    if (isNil(callback)) throw new Error('コールバックへの辺がありません。');
    expect(
      result.nodes.some(
        ({ id, kind }) => id === callback && kind === 'function',
      ),
    ).toBe(true);
    expect(
      hasEdge(result.edges, callback, 'function:src/first.ts#save', 'calls'),
    ).toBe(true);
  });

  it('1か所でも未解決の引数があると全供給元のcalls辺を作らない', () => {
    const { result } = extract({
      'src/run.ts': `export function run(callback: () => void) { callback(); }`,
      'src/first.ts': `import { run } from './run'; function save() {} run(save);`,
      'src/second.ts': `import { run } from './run'; declare const callback: () => void; run(callback);`,
    });
    expect(result.diagnostics.map(({ code }) => code)).toEqual([
      'UNRESOLVED_CALL',
    ]);
    expect(
      result.edges.filter(
        ({ from, kind }) =>
          from === 'function:src/run.ts#run' && kind === 'calls',
      ),
    ).toEqual([]);
  });

  it('抽出対象外のファイルからの供給があれば全供給元を未解決にする', () => {
    const { context, index, result } = extract({
      'src/run.ts': `export function run(callback: () => void) { callback(); }`,
      'src/actions.ts': `export function save() {}`,
      'src/first.ts': `import { run } from './run';
        import { save } from './actions';
        run(save);`,
      'src/excluded.test.ts': `import { run } from './run';
        import { save } from './actions';
        run(save);`,
    });
    expect(
      context.program
        .getSourceFiles()
        .some((file) => file.fileName.endsWith('/src/excluded.test.ts')),
    ).toBe(true);
    expect(
      context.files.some(({ path }) => path === 'src/excluded.test.ts'),
    ).toBe(false);
    const parameter = index.functions.find(
      ({ id }) => id === 'function:src/run.ts#run',
    )?.node.parameters[0];
    if (isNil(parameter)) throw new Error('補助関数の引数がありません。');
    const values = createProgramParameterCallers(
      context,
      index,
    ).allForParameter(parameter);
    expect(values).toHaveLength(2);
    expect(values?.some((value) => isNil(index.filePath(value)))).toBe(true);
    expect(
      result.diagnostics.map(({ code, anchor }) => [code, anchor?.ownerId]),
    ).toEqual([['UNRESOLVED_CALL', 'function:src/run.ts#run']]);
    expect(
      result.edges.filter(
        ({ from, kind }) =>
          from === 'function:src/run.ts#run' && kind === 'calls',
      ),
    ).toEqual([]);
  });

  it('constの関数を再代入した識別子で渡す場合は未解決にする', () => {
    const { context, index, result } = extract({
      'src/run.ts': `export function run(callback: () => void) { callback(); }`,
      'src/first.ts': `import { run } from './run';
        const save = () => {};
        save = () => {};
        run(save);`,
      'src/second.ts': `import { run } from './run'; run(() => {});`,
    });
    const parameter = index.functions.find(
      ({ id }) => id === 'function:src/run.ts#run',
    )?.node.parameters[0];
    if (isNil(parameter)) throw new Error('補助関数の引数がありません。');
    const values = createProgramParameterCallers(
      context,
      index,
    ).allForParameter(parameter);
    expect(values?.map((value) => value.getText()).sort()).toEqual([
      '() => {}',
      'save',
    ]);
    expect(
      result.diagnostics.map(({ code, anchor }) => [code, anchor?.ownerId]),
    ).toEqual([['UNRESOLVED_CALL', 'function:src/run.ts#run']]);
    expect(
      result.edges.filter(
        ({ from, kind }) =>
          from === 'function:src/run.ts#run' && kind === 'calls',
      ),
    ).toEqual([]);
  });

  it('分割代入の既定値と省略されたoptional引数も考慮する', () => {
    const { result } = extract({
      'src/hook.ts': `
        function fallback() {}
        export function useFilter({ serialize = fallback, onCommit }: {
          serialize?: () => void; onCommit?: () => void;
        } = {}) {
          serialize();
          onCommit?.();
        }`,
      'src/first.ts': `import { useFilter } from './hook';
        function save() {}
        useFilter({ serialize: save, onCommit: save });`,
      'src/second.ts': `import { useFilter } from './hook'; useFilter();`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges
        .filter(
          ({ from, kind }) =>
            from === 'function:src/hook.ts#useFilter' && kind === 'calls',
        )
        .map(({ to }) => to)
        .sort(),
    ).toEqual([
      'function:src/first.ts#save',
      'function:src/first.ts#save',
      'function:src/hook.ts#fallback',
    ]);
  });

  it('オプショナル呼び出しの依存は渡した関数の本文から1回記録する', () => {
    const { result } = extract({
      'src/entry.ts': `
        function save() {}
        function run(callback?: () => void) { callback?.(); }
        export function first() { run(() => save()); }
      `,
    });
    expect(result.diagnostics).toEqual([]);
    const calls = result.edges.filter(({ kind }) => kind === 'calls');
    expect(
      calls.filter(({ to }) => to === 'function:src/entry.ts#save'),
    ).toHaveLength(1);
    expect(
      calls.filter(({ from }) => from === 'function:src/entry.ts#run'),
    ).toEqual([]);
  });

  it('フックの戻り値を分割代入した呼び出しをフック内のcallbackへ結ぶ', () => {
    const { result } = extract({
      'node_modules/@types/react/index.d.ts':
        'export function useCallback<T>(callback: T, deps: readonly unknown[]): T;',
      'src/useMessages.ts': `
        import { useCallback } from 'react';
        function send() {}
        export function useMessages() {
          const addMessage = useCallback(() => send(), []);
          return { addMessage, clear: () => {} };
        }
      `,
      'src/page.ts': `
        import { useMessages } from './useMessages';
        export function Page() {
          const { addMessage: notify, clear } = useMessages();
          notify();
          clear();
        }
      `,
    });
    const callback =
      'function:src/useMessages.ts#useMessages/callback:useCallback:addMessage';
    expect(
      hasEdge(result.edges, 'function:src/page.ts#Page', callback, 'calls'),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        callback,
        'function:src/useMessages.ts#send',
        'calls',
      ),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'function:src/page.ts#Page',
        'function:src/useMessages.ts#useMessages/clear',
        'calls',
      ),
    ).toBe(true);
    expect(result.diagnostics).toEqual([]);
  });

  it('repo内の除外generated sourceを外部library扱いせず未解決依存を残す', () => {
    const { result } = extract();
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/usesGenerated.ts')
        .map((item) => item.code)
        .sort(),
    ).toEqual(['UNRESOLVED_CALL', 'UNRESOLVED_IMPORT']);
    expect(
      hasEdge(
        result.edges,
        'function:src/usesGenerated.ts#useGenerated',
        'module:src/usesGenerated.ts',
        'unresolved',
      ),
    ).toBe(true);
  });

  it('開始位置が同じ入れ子callも構文が異なれば別の警告として保持する', () => {
    const { result } = extract({
      'src/entry.ts': 'export function run() { missing()(); }',
    });
    expect(result.diagnostics).toHaveLength(2);
    expect(
      new Set(result.diagnostics.map((item) => JSON.stringify(item.source)))
        .size,
    ).toBe(1);
    expect(
      new Set(result.diagnostics.map((item) => item.anchor?.syntaxHash)).size,
    ).toBe(2);
    expect(result.diagnostics.map((item) => item.anchor?.occurrence)).toEqual([
      0, 0,
    ]);
  });

  it('全警告にanchorを付け、表示位置だけの変更では同一性を維持する', () => {
    const warnings = extract().result.diagnostics;
    expect(warnings.length).toBeGreaterThan(0);
    for (const warning of warnings)
      expect(diagnosticAnchorSchema.safeParse(warning.anchor).success).toBe(
        true,
      );
    const before = extract({
      'src/entry.ts': "export function run() { missing('a'); missing('a'); }",
    }).result.diagnostics;
    const after = extract({
      'src/entry.ts':
        '\n// コメントの追加\nexport function run() {\n  missing("a");\n  /* 再通知ではなく別の呼出 */ missing("a");\n}',
    }).result.diagnostics;
    expect(after.map((item) => item.anchor)).toEqual(
      before.map((item) => item.anchor),
    );
    expect(after.map((item) => item.source)).not.toEqual(
      before.map((item) => item.source),
    );
    expect(before.map((item) => item.anchor?.occurrence)).toEqual([0, 1]);
  });

  it('同じsnapshotは入力順と関係なくbyte一致する', () => {
    const first = extract().result;
    const second = extract(
      Object.fromEntries(Object.entries(fixture).reverse()),
    ).result;
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });
});

describe('依存先を持たない呼出', () => {
  const rhfTypes = `
type Field = { onChange(value: string): void; onBlur(): void };
export declare function Controller(props: { render: (value: { field: Field }) => unknown }): unknown;
export declare function useController(): { field: Field };
export declare function useForm(): {
  register(name: string): unknown;
  reset(): void;
  handleSubmit(valid: () => void, invalid?: () => void): (event?: unknown) => Promise<void>;
};
export declare function useFormContext(): ReturnType<typeof useForm>;`;

  it('RHFのfield、register、reset、送信関数を解決し、名前付き検証関数への辺を残す', () => {
    const { result } = extract({
      'node_modules/react-hook-form/index.d.ts': rhfTypes,
      'src/entry.tsx': `
import { Controller as Field, useForm, useController } from 'react-hook-form';
function valid() {}
function invalid() {}
function saveAction() {}
export async function run(event: unknown) {
  const { register, reset, handleSubmit } = useForm();
  register('amount');
  reset();
  const form = useForm();
  form.register('amount');
  form.reset();
  const { field: controlled } = useController();
  controlled.onChange('1');
  controlled.onBlur();
  const controller = useController();
  controller.field.onChange('1');
  controller.field.onBlur();
  const send = handleSubmit(valid, invalid);
  await send(event);
  await handleSubmit(valid)(event);
  await handleSubmit(() => saveAction())(event);
  return <Field render={({field}) => {
    field.onChange('1');
    field.onBlur();
    return null;
  }} />;
}`,
    });
    expect(result.diagnostics).toEqual([]);
    for (const name of ['valid', 'invalid']) {
      expect(
        hasEdge(
          result.edges,
          'function:src/entry.tsx#run',
          `function:src/entry.tsx#${name}`,
          'calls',
        ),
      ).toBe(true);
    }
    expect(result.edges).toContainEqual(
      expect.objectContaining({
        kind: 'calls',
        to: 'function:src/entry.tsx#saveAction',
      }),
    );
  });

  it('別名で import した useFormContext の register・reset を解決する', () => {
    const { result } = extract({
      'node_modules/react-hook-form/index.d.ts': rhfTypes,
      'src/entry.tsx': `
import { useFormContext as useParentForm } from 'react-hook-form';
export function run() {
  const { register, reset } = useParentForm();
  register('amount');
  reset();
  const form = useParentForm();
  form.register('amount');
  form.reset();
}`,
    });
    expect(result.diagnostics).toEqual([]);
  });

  it('名前が同じ自作のRHF APIとfieldの操作は未解決のまま残す', () => {
    const { result } = extract({
      'node_modules/react-hook-form/index.d.ts': rhfTypes,
      'src/entry.tsx': `
import type {} from 'react-hook-form';
type Field = { onChange(value: string): void; onBlur(): void };
declare function Controller(props: { render: (value: { field: Field }) => unknown }): unknown;
declare function useController(): { field: Field };
declare function handleSubmit(fn: () => void): () => void;
declare const custom: { field: Field };
export function run() {
  const { field } = useController();
  field.onChange('1');
  const { field: fake } = custom;
  fake.onBlur();
  const send = handleSubmit(() => {});
  send();
  return <Controller render={({field}) => {
    field.onChange('1');
    return null;
  }} />;
}`,
    });
    const lines = result.diagnostics
      .filter(({ code }) => code === 'UNRESOLVED_CALL')
      .map(({ source }) => {
        if (isNil(source)) throw new Error('診断のソース位置がありません。');
        return source.line;
      });
    expect(lines).toEqual(expect.arrayContaining([10, 12, 14, 16]));
  });

  it('標準タイマーへ渡した名前付き関数にcallsの辺を追加する', () => {
    const { result } = extract({
      'lib.d.ts': `/// <reference no-default-lib="true"/>
declare function setTimeout(fn: () => void, delay: number): number;
declare function setInterval(fn: () => void, delay: number): number;
declare function clearTimeout(timer: number): void;
declare function clearInterval(timer: number): void;`,
      'src/entry.ts': `
function execute() {}
function repeat() {}
export function run() {
  clearTimeout(setTimeout(execute, 100));
  clearInterval(setInterval(repeat, 100));
}`,
    });
    expect(result.diagnostics).toEqual([]);
    for (const name of ['execute', 'repeat']) {
      expect(
        hasEdge(
          result.edges,
          'function:src/entry.ts#run',
          `function:src/entry.ts#${name}`,
          'calls',
        ),
      ).toBe(true);
    }
  });

  it('Reactの状態の作成と更新、Reactと標準のイベント、HTMLとSVGのフォーカスを通す', () => {
    const { result } = extract({
      ...trustedCallTypes,
      'src/entry.tsx': `
import * as React from 'react';
export function Widget(init: number) {
  const [state, setX] = React.useState(() => init);
  const [, addOptimistic] = React.useOptimistic(state, (s, a: number) => s + a);
  const ref = React.useRef<HTMLInputElement>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const handle = (event: React.FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setX((prev) => prev + 1);
    addOptimistic(1);
    ref.current?.focus();
    ref.current?.blur();
    svgRef.current?.focus();
  };
  return <div><input ref={ref} onClick={handle} /><svg ref={svgRef} /></div>;
}
export function onNativeEvent(event: Event) {
  event.preventDefault();
  event.stopPropagation();
}`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.edges.filter(({ kind }) => kind !== 'contains')).toEqual([]);
  });

  it('インストール済みのDOM型とReactの型が併合されたrefでfocusを通す', () => {
    const declarations = [
      'node_modules/typescript/lib/lib.es5.d.ts',
      'node_modules/typescript/lib/lib.dom.d.ts',
      'node_modules/@types/react/global.d.ts',
      'node_modules/@types/react/index.d.ts',
    ];
    const { result } = extract({
      ...Object.fromEntries(
        declarations.map((path) => [
          path,
          readFileSync(join(process.cwd(), path), 'utf8'),
        ]),
      ),
      'src/entry.tsx': `import { useRef } from 'react';
export function Widget() {
  const input = useRef<HTMLInputElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const div = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  input.current?.focus();
  svg.current?.focus();
  div.current?.focus();
  section.current?.focus();
  return <><input ref={input} /><svg ref={svg} /><div ref={div} /><section ref={section} /></>;
}`,
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.edges.filter(({ kind }) => kind !== 'contains')).toEqual([]);
  });
});

describe('依存抽出の実装由来と生成物境界', () => {
  const extractBoundary = () => extract({ ...fixture, ...boundaries });

  it('外部interfaceのmethod/property callbackを同じ未解決として保持する', () => {
    const { result } = extractBoundary();
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/methodCallbacks.ts')
        .map((item) => item.code),
    ).toEqual(['UNRESOLVED_CALL', 'UNRESOLVED_CALL']);
    expect(
      hasEdge(
        result.edges,
        'function:src/methodCallbacks.ts#invoke',
        'module:src/methodCallbacks.ts',
        'unresolved',
      ),
    ).toBe(true);
  });

  it('factory・constructor・SSR wrapperとoptions aliasの非public/dynamic schemaを診断する', () => {
    const { result } = extractBoundary();
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/factorySchema.ts')
        .map((item) => item.code),
    ).toEqual([
      'UNRESOLVED_DB_SCHEMA',
      'UNRESOLVED_DB_SCHEMA',
      'UNRESOLVED_DB_SCHEMA',
      'UNRESOLVED_DB_SCHEMA',
      'UNRESOLVED_DB_SCHEMA',
      'UNRESOLVED_DB_SCHEMA',
      'UNRESOLVED_DB_SCHEMA',
    ]);
    expect(
      result.nodes.filter((node) =>
        /(?:factory|constructor|wrapper|dynamic|computed|mutated|wrapper_mutated)_private$/.test(
          node.id,
        ),
      ),
    ).toEqual([]);
    expect(
      hasEdge(
        result.edges,
        'function:src/factorySchema.ts#schemas',
        'table:factory_public',
        'uses',
      ),
    ).toBe(true);
  });

  it('PostgrestClient は第2引数の schema が public のときだけ DB 依存として確定する', () => {
    const { result } = extract({
      ...fixture,
      'node_modules/@supabase/postgrest-js/index.d.ts': `
        export interface Query { select(): unknown; }
        export declare class PostgrestClient {
          constructor(url: string, options?: { schema?: string });
          from(table: string): Query;
        }`,
      'src/restClient.ts': `
        import { PostgrestClient } from '@supabase/postgrest-js';
        const create = (url: string) => new PostgrestClient(url, { schema: 'public' });
        export function known() { create('fixture-url').from('rest_public'); }
        export function omitted() { new PostgrestClient('fixture-url').from('rest_default'); }
        export function hidden() { new PostgrestClient('fixture-url', { schema: 'private' }).from('rest_private'); }
        export function dynamic(schema: string) { new PostgrestClient('fixture-url', { schema }).from('rest_dynamic'); }`,
    });
    expect(
      result.edges
        .filter((edge) => edge.to.startsWith('table:rest_'))
        .map((edge) => [edge.from, edge.to]),
    ).toEqual([
      ['function:src/restClient.ts#known', 'table:rest_public'],
      ['function:src/restClient.ts#omitted', 'table:rest_default'],
    ]);
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/restClient.ts')
        .map((item) => item.code),
    ).toEqual(['UNRESOLVED_DB_SCHEMA', 'UNRESOLVED_DB_SCHEMA']);
  });

  it('型注釈・as・satisfiesでSDK型を付けたlocal fakeをDB実装と確定しない', () => {
    const { result } = extractBoundary();
    expect(result.nodes.some((node) => node.id.includes('not_database'))).toBe(
      false,
    );
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/fakeSdk.ts')
        .map((item) => item.code),
    ).toEqual([]);
    // 型の付け方に関係なく、object literal に書いた関数を呼ぶ。
    expect(
      result.edges
        .filter(
          (edge) =>
            edge.from === 'function:src/fakeSdk.ts#invoke' &&
            edge.kind === 'calls',
        )
        .map((edge) => edge.to),
    ).toEqual([
      'function:src/fakeSdk.ts#local',
      'function:src/fakeSdk.ts#local',
      'function:src/fakeSdk.ts#local',
    ]);
  });

  it('local関数のbind/call/applyを標準lib実装として捨てず未解決に残す', () => {
    const { result } = extractBoundary();
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/bound.ts')
        .map((item) => item.code),
    ).toEqual([
      'UNRESOLVED_CALL',
      'UNRESOLVED_CALL',
      'UNRESOLVED_CALL',
      'UNRESOLVED_CALL',
      'UNRESOLVED_CALL',
      'UNRESOLVED_CALL',
      'UNRESOLVED_CALL',
      'UNRESOLVED_CALL',
    ]);
    expect(
      result.edges.filter(
        (edge) => edge.source.file === 'src/bound.ts' && edge.kind === 'calls',
      ),
    ).toEqual([]);
  });

  it('manifest内のPanda生成moduleとimport/usesを保持し、一般generatedは未解決にする', () => {
    const { context, result } = extractBoundary();
    expect(
      result.diagnostics.filter((item) => item.source?.file === 'src/panda.ts'),
    ).toEqual([]);
    expect(
      hasEdge(
        result.edges,
        'module:src/panda.ts',
        'module:styled-system/css/index.d.ts',
        'imports',
      ),
    ).toBe(true);
    expect(
      hasEdge(
        result.edges,
        'module:src/panda.ts',
        'module:styled-system/css/css.d.ts',
        'uses',
      ),
    ).toBe(true);
    expect(
      result.nodes.find(
        (node) => node.id === 'module:styled-system/css/css.d.ts',
      )?.source,
    ).toEqual({ file: 'styled-system/css/css.d.ts', line: 1, column: 1 });
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/usesGenerated.ts')
        .map((item) => item.code)
        .sort(),
    ).toEqual(['UNRESOLVED_CALL', 'UNRESOLVED_IMPORT']);
    expect(() =>
      inventorySchema.parse({
        schemaVersion: 2,
        extractorVersion: '2',
        surfaceAnalysis: {
          sites: [],
          bindings: [],
          diagnostics: [],
          storyReferences: [],
        },
        source: context.manifest,
        ...result,
      }),
    ).not.toThrow();
  });

  it('manifestにない同名生成rootをlibrary境界へ昇格しない', () => {
    const context = createSourceFixture({ ...fixture, ...boundaries });
    context.manifest.files = context.manifest.files.filter(
      (file) => !file.path.startsWith('styled-system/'),
    );
    const result = extractDependencies(context, createSourceIndex(context));
    expect(
      result.nodes.some((node) => node.id.startsWith('module:styled-system/')),
    ).toBe(false);
    expect(
      result.diagnostics
        .filter((item) => item.source?.file === 'src/panda.ts')
        .map((item) => item.code),
    ).toContain('UNRESOLVED_IMPORT');
    expect(
      result.diagnostics.filter(
        (item) =>
          item.source?.file === 'src/panda.ts' &&
          item.code === 'UNRESOLVED_CALL',
      ),
    ).toHaveLength(3);
  });

  const recipeFiles = (supplied: string) => ({
    ...fixture,
    ...boundaries,
    'styled-system/recipes/index.d.ts': `export { button } from './button';`,
    'styled-system/recipes/button.d.ts': `export declare const button: { (props?: Record<string, unknown>): Record<string, string>; variantKeys: string[] };`,
    'src/style.ts': `type Recipe = (props?: Record<string, unknown>) => Record<string, string>;
export const create = (recipe: Recipe) => {
  const inner = (props: Record<string, unknown>) => recipe(props);
  return inner;
};`,
    'src/first.ts': `import { button } from '../styled-system/recipes';
import { create } from './style';
export const first = create(button);`,
    'src/second.ts': supplied,
  });
  const styleDiagnostics = (files: Record<string, string>) =>
    extract(files)
      .result.diagnostics.filter((item) => item.source?.file === 'src/style.ts')
      .map((item) => item.code);

  it('全呼び出し元が生成したrecipeを渡す引数の呼出を、生成moduleへのusesの辺にする', () => {
    const { result } = extract(
      recipeFiles(`import { button } from '../styled-system/recipes';
import { create } from './style';
export const second = create(button);`),
    );
    expect(
      result.diagnostics.filter((item) => item.source?.file === 'src/style.ts'),
    ).toEqual([]);
    expect(
      hasEdge(
        result.edges,
        'function:src/style.ts#create/inner',
        'module:styled-system/recipes/button.d.ts',
        'uses',
      ),
    ).toBe(true);
  });

  it('生成物でない値を渡す呼び出し元があれば未解決に残す', () => {
    expect(
      styleDiagnostics(
        recipeFiles(`import { create } from './style';
declare const own: (props?: Record<string, unknown>) => Record<string, string>;
export const second = create(own);`),
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });

  it('recipes以外の生成物を渡す呼び出し元があれば未解決に残す', () => {
    expect(
      styleDiagnostics(
        recipeFiles(`import { css } from '../styled-system/css';
import { create } from './style';
export const second = create(css);`),
      ),
    ).toEqual(['UNRESOLVED_CALL']);
  });
});

const contextReactTypes = `
  export interface Context<T> { Provider: unknown; (props: { value: T }): unknown }
  export function createContext<T>(value: T): Context<T>;
  export function useContext<T>(context: Context<T>): T;
  export function useCallback<T>(callback: T, deps: readonly unknown[]): T;
`;

describe('React Contextの呼出依存', () => {
  const inspect = (source: string, extra: Record<string, string> = {}) =>
    extract({
      'node_modules/react/index.d.ts': contextReactTypes,
      'src/context.tsx': source,
      ...extra,
    }).result;
  const context = `
    import { createContext, useContext, useCallback } from 'react';
    const fallback = () => {};
    export const Prompt = createContext(fallback);
    export const useAuthPrompt = () => useContext(Prompt);
    export function run() { const open = useAuthPrompt(); open(); }
    function first() {}
    function second() {}
  `;
  const called = (result: ReturnType<typeof inspect>) =>
    result.edges
      .filter(
        ({ from, kind }) =>
          from === 'function:src/context.tsx#run' && kind === 'calls',
      )
      .map(({ to }) => to);

  it('既定値と2つのProviderに渡した関数をすべて呼出先にする', () => {
    const result = inspect(`${context}
      export const Root = () => <><Prompt value={first}/><Prompt.Provider value={second}/></>;
    `);
    expect(result.diagnostics).toEqual([]);
    expect(called(result)).toEqual(
      expect.arrayContaining([
        'function:src/context.tsx#fallback',
        'function:src/context.tsx#first',
        'function:src/context.tsx#second',
      ]),
    );
  });

  it('匿名の既定値とuseCallbackで作ったProviderの関数を登録する', () => {
    const result = inspect(`
      import { createContext, useContext, useCallback } from 'react';
      const Prompt = createContext(() => {});
      const useAuthPrompt = () => useContext(Prompt);
      export function run() { const open = useAuthPrompt(); open(); }
      export function Root() {
        const open = useCallback(() => {}, []);
        return <Prompt value={open}/>;
      }
    `);
    expect(result.diagnostics).toEqual([]);
    expect(called(result)).toContain(
      'function:src/context.tsx#Root/callback:useCallback:open',
    );
    const fallback = result.nodes.find(
      ({ symbol }) => symbol === 'Prompt:default',
    );
    expect(fallback).toBeDefined();
    expect(called(result)).toContain(fallback?.id);
  });

  it.each([
    '!value',
    'isNil(value)',
  ])('nullをthrowで弾くフックのメンバーを解決する: %s', (guard) => {
    const result = inspect(
      `
      import { createContext, useContext } from 'react';
      import { isNil } from 'ramda';
      const Auth = createContext<{ clear: () => void } | null>(null);
      function useAuth() { const value = useContext(Auth); if (${guard}) throw 'missing'; return value; }
      function clear() {}
      const value = { clear };
      export const Root = () => <Auth.Provider value={value}/>;
      export function run() { const { clear: clearUser } = useAuth(); clearUser(); useAuth().clear(); }
    `,
      {
        'node_modules/ramda/index.d.ts':
          'export function isNil(value: unknown): boolean;',
      },
    );
    expect(result.diagnostics).toEqual([]);
    expect(
      called(result).filter((id) => id === 'function:src/context.tsx#clear'),
    ).toHaveLength(2);
  });

  it.each([
    'function receive(value: unknown) {} receive(Prompt);',
    'const alias = Prompt;',
    'declare const unknownValue: () => void; export const Second = () => <Prompt value={unknownValue}/>;',
  ])('参照が逃げるかProviderが未解決なら辺を確定しない: %s', (extra) => {
    const result = inspect(
      `${context} export const Root = () => <Prompt value={first}/>; ${extra}`,
    );
    expect(
      result.diagnostics.some(({ code }) => code === 'UNRESOLVED_CALL'),
    ).toBe(true);
    expect(called(result)).not.toContain('function:src/context.tsx#first');
    expect(called(result)).not.toContain('function:src/context.tsx#fallback');
  });

  it('別パッケージのcreateContextを認定しない', () => {
    const result = inspect(
      context.replace(
        "import { createContext, useContext, useCallback } from 'react';",
        "import { createContext } from 'fake-react'; import { useContext, useCallback } from 'react';",
      ),
      {
        'node_modules/fake-react/index.d.ts': contextReactTypes,
      },
    );
    expect(
      result.diagnostics.some(({ code }) => code === 'UNRESOLVED_CALL'),
    ).toBe(true);
    expect(called(result)).not.toContain('function:src/context.tsx#fallback');
  });
});
