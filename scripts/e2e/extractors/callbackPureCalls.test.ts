import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import {
  SAVE,
  createSurfaceCallbackFixture as setup,
} from '../fixtures/surfaceCallbacks';

const library = {
  'lib.d.ts': `/// <reference no-default-lib="true"/>
interface Function { bind(this: Function, value: unknown, ...rest: unknown[]): Function }
interface CallableFunction extends Function {}
interface Object {}
interface RegExp {}
interface Number {}
interface IArguments {}
interface Boolean {}
interface BooleanConstructor { (value?: unknown): boolean }
declare var Boolean: BooleanConstructor;
interface String { trim(): string }
interface Array<T> {
  some(predicate: (value: T) => unknown): boolean;
  forEach(callback: (value: T) => void): void;
}
interface Date { toISOString(): string }
interface DateConstructor { new (value?: string): Date; now(): number }
declare var Date: DateConstructor;
interface FormData { set(name: string, value: string): void }
declare var FormData: { new (): FormData };
interface Math { round(value: number): number }
interface Promise<T> {}
interface PromiseConstructor {
  new (executor: (resolve: () => void) => void): Promise<void>;
  race(values: unknown[]): Promise<void>;
}
declare var Promise: PromiseConstructor;
declare var Math: Math;
interface URL { pathname: string }
declare var URL: { prototype: URL; new (url: string, base?: string): URL };
interface Element {}
interface HTMLOrSVGElement { focus(): void; blur(): void }
interface HTMLElement extends Element, HTMLOrSVGElement {}
declare var HTMLElement: { prototype: HTMLElement; new (): HTMLElement };
interface HTMLInputElement extends HTMLElement { value: string }
declare var HTMLInputElement: { prototype: HTMLInputElement; new (): HTMLInputElement };
type Pick<T, K extends keyof T> = { [P in K]: T[P] };
interface Location { assign(url: string): void }
declare var location: Location;
declare function setTimeout(callback: () => void, delay: number): number;
declare function setInterval(callback: () => void, delay: number): number;
declare function clearTimeout(timer: number): void;
declare function clearInterval(timer: number): void;`,
  'node_modules/ramda/index.d.ts':
    'export declare function isNil(value: unknown): value is null | undefined;',
  'node_modules/react-hook-form/index.d.ts': `
export declare function useForm(): {
  handleSubmit(valid: () => void, invalid?: () => void): (event?: unknown) => void;
  register(name: string): unknown;
  reset(values?: unknown): void;
  setError(name: string, error: { message: string }): void;
};
export declare function useFieldArray(): {
  append(value: unknown): void;
  move(from: number, to: number): void;
  remove(index: number): void;
};`,
  'node_modules/next/navigation.d.ts':
    'export declare function useRouter(): { refresh(): void }; export declare function unstable_rethrow(error: unknown): void;',
};

const reactLibrary = {
  'node_modules/react/index.d.ts': "export * from '../@types/react/index';",
  'node_modules/@types/react/index.d.ts': `
export interface BaseSyntheticEvent { preventDefault(): void; stopPropagation(): void }
export interface FormEvent extends BaseSyntheticEvent {}
export interface RefObject<T> { current: T | null }
export declare function useRef<T>(initial: T | null): RefObject<T>;
export declare function useImperativeHandle<T>(ref: RefObject<T>, create: () => T): void;
export declare function useState<T>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void];
export declare function useOptimistic<S, A>(state: S, reducer: (state: S, action: A) => S): [S, (action: A) => void];`,
  'node_modules/@types/react/global.d.ts': `
interface HTMLElement extends Element {}
interface HTMLInputElement extends HTMLElement {}`,
};
const nuqsTypes = `
type Options = { shallow?: boolean };
type Params = { q: string };
export declare function useQueryState(key: string, options: Options): [string, (next: string | ((prev: string) => string)) => void];
export declare function useQueryStates(keys: Params, options: Options): [Params, (next: Params) => void];`;

const resolutionOf = (source: string, extra: Record<string, string> = {}) => {
  const { candidate, resolve } = setup(source, { ...library, ...extra });
  const { bindings } = resolve([candidate(0)]);
  return bindings[0]?.branches[0]?.resolution;
};

const externalLibrary = {
  'lib.d.ts': `${library['lib.d.ts']}
interface Body { formData(): FormData; json(): unknown; arrayBuffer(): object; blob(): object; text(): string }
interface Request extends Body {}
interface Response extends Body {}
declare var Request: { new (): Request };
declare var Response: { new (): Response };`,
  'node_modules/ts-pattern/index.d.ts': `
export interface Match {
  with(pattern: string, handler: () => void): Match;
  when(predicate: () => boolean, handler: () => void): Match;
  otherwise(handler: () => void): void;
  exhaustive(): void;
  run(): void;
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
}
declare module 'cloudflare:workers' {
  export abstract class WorkerEntrypoint { ctx: object }
  export const exports: object;
  export const env: object;
}`,
  'node_modules/@opennextjs/cloudflare/index.d.ts': `
export function getCloudflareContext(): { env: { BUCKET: R2Bucket } };`,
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

type ServiceResolutionOptions = {
  bot?: string;
  receiver?: string;
  argument?: string;
};

/** 別の Worker のクラスを結び付けて呼ぶコードの解析結果 */
const serviceResolution = ({
  bot = `import { WorkerEntrypoint } from 'cloudflare:workers';
export class Service extends WorkerEntrypoint { start(id: unknown) {} }`,
  receiver = 'bot',
  argument = `'id'`,
}: ServiceResolutionOptions = {}) =>
  resolutionOf(
    `
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';
import type { Service } from './bot';
type Env = { BUCKET: R2Bucket; BOT?: Service };
const handler = async (supplied: Service) => {
  const bot = (getCloudflareContext().env as Env).BOT;
  if (isNil(bot)) throw 'missing';
  await ${receiver}.start(${argument});
};
const observed = [handler];`,
    { ...externalLibrary, 'src/bot.ts': bot },
  );

/** この Worker 自身の入口を、別の実行として呼ぶコードの解析結果 */
const ownEntrypointResolution = ({
  source = `import { exports } from 'cloudflare:workers';`,
  bot = `import { WorkerEntrypoint } from 'cloudflare:workers';
export class Service extends WorkerEntrypoint { start(id: unknown) {} }`,
  argument = `'id'`,
} = {}) =>
  resolutionOf(
    `
${source}
import type { Service } from './bot';
const handler = async () => {
  await (exports as { Service: Service }).Service.start(${argument});
};
const observed = [handler];`,
    { ...externalLibrary, 'src/bot.ts': bot },
  );

/** この Worker に結んだバケットを、実行環境の env から取って呼ぶコードの解析結果 */
const ownBucketResolution = ({
  source = `import { env } from 'cloudflare:workers';`,
  type = 'R2Bucket',
  argument = `'key'`,
} = {}) =>
  resolutionOf(
    `
${source}
declare class OtherBucket { get(key: unknown): object }
const handler = () => (env as { BUCKET: ${type} }).BUCKET.get(${argument});
const observed = [handler];`,
    externalLibrary,
  );

const mergedFetchLibrary = {
  ...externalLibrary,
  'lib.d.ts': `${externalLibrary['lib.d.ts']}
interface Promise<T> { then<U>(onfulfilled: (value: T) => U): Promise<U> }
declare var onmessage: unknown;
declare function fetch(url: string): Promise<Response>;`,
  'node_modules/undici-types/index.d.ts': `
export class Request { formData(): object }
export class Response { json(): unknown }`,
  'node_modules/@cloudflare/workers-types/index.d.ts': `${externalLibrary['node_modules/@cloudflare/workers-types/index.d.ts']}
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
  ...externalLibrary,
  'lib.d.ts': `${externalLibrary['lib.d.ts']}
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
  it('cloudflare:workers の env から取ったR2のバケットを通す', () => {
    expect(ownBucketResolution()).toEqual({ kind: 'local' });
  });

  it.each([
    ['同じ名前の別の env', { source: 'declare const env: object;' }],
    [
      '入口の exports',
      { source: `import { exports as env } from 'cloudflare:workers';` },
    ],
    ['R2でないクラス', { type: 'OtherBucket' }],
    ['関数を渡す呼出', { argument: '(() => {}) as never' }],
  ])('バケットの取り方が違うとき（%s）は未解決に残す', (_case, options) => {
    expect(ownBucketResolution(options)).toMatchObject({
      kind: 'unresolved',
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it('NodeのFetch型が併合されたNextRequestとfetcherの戻り値を通す', () => {
    const resolution = resolutionOf(
      `
import type { NextRequest } from 'next/server';
declare const fetcher: typeof fetch;
const response = await fetcher('/');
const handler = (request: NextRequest) => { request.formData(); response.json(); };
const observed = [handler];`,
      mergedFetchLibrary,
    );
    expect(resolution).toEqual({ kind: 'local' });
  });

  it('標準DOMの読み取りとスクロール・フォーカスを通す', () => {
    const resolution = resolutionOf(
      `
const handler = (id: string, root: HTMLElement) => {
  const el = document.getElementById(id);
  document.querySelector('a'); document.querySelectorAll('a');
  el.getAttribute('tabindex'); el.hasAttribute('tabindex'); el.getBoundingClientRect();
  getComputedStyle(el); window.getComputedStyle(el);
  el.closest('a'); el.matches('a'); el.contains(root);
  el.focus({ preventScroll: true }); el.blur(); el.scrollIntoView({ behavior: 'smooth' });
  root.scrollTo({ top: 0 }); root.scrollBy(0, 1); window.scrollTo(0, 1);
};
const observed = [handler];`,
      domLibrary,
    );
    expect(resolution).toEqual({ kind: 'local' });
  });

  it.each([
    ['HTMLElementのclick', '', 'el: HTMLElement', 'el.click();'],
    [
      '自作のscrollIntoView',
      'declare class CustomElement { scrollIntoView(options: object): void }',
      'el: CustomElement',
      'el.scrollIntoView({});',
    ],
    [
      'addEventListener',
      '',
      'el: HTMLElement',
      "el.addEventListener('click', () => {});",
    ],
    ['location.assign', '', '', "window.location.assign('/');"],
  ])('%sは未解決に残す', (_case, declaration, parameters, operation) => {
    const resolution = resolutionOf(
      `${declaration}
const handler = (${parameters}) => { ${operation} };
const observed = [handler];`,
      domLibrary,
    );
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it('別ファイルのenvプロパティへの書き込みがあればR2を未解決に残す', () => {
    const resolution = resolutionOf(
      `
import { getCloudflareContext } from '@opennextjs/cloudflare';
type Env = { BUCKET: R2Bucket };
const { env } = getCloudflareContext();
const bucket = (env as Env).BUCKET;
const handler = () => bucket.put('key', 'value');
const observed = [handler];`,
      {
        ...externalLibrary,
        'src/mutate.ts': `import { getCloudflareContext } from '@opennextjs/cloudflare';
export function change(bucket: R2Bucket) { const { env } = getCloudflareContext(); env.BUCKET = bucket; }`,
      },
    );
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it('ts-patternの鎖に渡したその場の関数のActionを追う', () => {
    const resolution = resolutionOf(
      `
import { match } from 'ts-pattern';
import { save } from './actions';
const handler = (value: string) => {
  match(value).with('a', () => { void save(); }).when(() => true, function () {}).exhaustive();
  match(value).with('a', () => {}).otherwise(() => {});
  match(value).with('a', () => {}).run();
};
const observed = [handler];`,
      externalLibrary,
    );
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('setQueriesDataに渡したその場のupdaterのActionを追う', () => {
    const resolution = resolutionOf(
      `
import type { QueryClient } from '@tanstack/react-query';
import { save } from './actions';
declare const client: QueryClient;
const handler = () => {
  client.setQueriesData({}, data => { void save(); return data; });
};
const observed = [handler];`,
      externalLibrary,
    );
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('QueryClient・標準のBodyとNextの型の呼出をlocalとして扱う', () => {
    const resolution = resolutionOf(
      `
import type { QueryClient } from '@tanstack/react-query';
import type { NextRequest, NextResponse } from 'next/server';
import type { LinkProps } from 'next/dist/client/link';
declare const client: QueryClient;
declare const request: NextRequest;
declare const response: NextResponse;
const handler: LinkProps['onNavigate'] = event => {
  client.cancelQueries({}); client.setQueriesData({}, data => data + 1); client.setQueriesData({}, 1);
  request.formData(); response.json(); response.arrayBuffer(); response.blob(); response.text();
  request.cookies.getAll(); request.cookies.set('a', 'b'); response.cookies.set('a', 'b');
  request.nextUrl.clone(); event.preventDefault();
};
const observed = [handler];`,
      externalLibrary,
    );
    expect(resolution).toEqual({ kind: 'local' });
  });

  it('envからローカル関数とconstを経たR2バケットの呼出をlocalとして扱う', () => {
    const resolution = resolutionOf(
      `
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { isNil } from 'ramda';
type Env = { BUCKET: R2Bucket };
const getBucket = () => {
  const { env } = getCloudflareContext();
  const bucket = (env as Env).BUCKET;
  if (isNil(bucket)) throw 'missing';
  return bucket;
};
const handler = () => {
  const bucket = getBucket();
  bucket.put('key', 'value'); bucket.delete('key'); bucket.get('key');
  getBucket().put('key', 'value');
  (getCloudflareContext().env as Env).BUCKET.put('key', 'value');
};
const observed = [handler];`,
      externalLibrary,
    );
    expect(resolution).toEqual({ kind: 'local' });
  });

  it.each([
    [
      '自作match',
      `import { match } from './fake';`,
      '',
      `match('a').with('a', () => {}).run();`,
    ],
    [
      '名前付きhandler',
      `import { match } from 'ts-pattern'; declare const named: () => void;`,
      '',
      `match('a').with('a', () => {}).with('b', named);`,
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
      `export {}; declare class Body { formData(): object }`,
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
    const resolution = resolutionOf(
      `${declaration}
const handler = (${parameters}) => { ${operation} };
const observed = [handler];`,
      {
        ...externalLibrary,
        'src/fake.ts': `import { match as realMatch } from 'ts-pattern'; export function match(value: string) { return realMatch(value); }`,
      },
    );
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      diagnostics: expect.arrayContaining([
        expect.objectContaining({ code: 'SURFACE_CALLBACK_UNKNOWN' }),
      ]),
    });
  });

  it('結び付けた別のWorkerの呼出をlocalとして扱う', () => {
    expect(serviceResolution()).toEqual({ kind: 'local' });
  });

  it.each([
    [
      'WorkerEntrypointを継がないクラス',
      { bot: `export class Service { start(id: string) {} }` },
    ],
    [
      '自作のWorkerEntrypointを継ぐクラス',
      {
        bot: `class WorkerEntrypoint {} export class Service extends WorkerEntrypoint { start(id: string) {} }`,
      },
    ],
    ['envから取っていない値', { receiver: 'supplied' }],
    ['関数を渡す呼出', { argument: '() => {}' }],
  ])('%sは未解決に残す', (_case, options) => {
    expect(serviceResolution(options)).toMatchObject({ kind: 'unresolved' });
  });

  it('このWorker自身の入口の呼出をlocalとして扱う', () => {
    expect(ownEntrypointResolution()).toEqual({ kind: 'local' });
  });

  it.each([
    ['自作のexports', { source: 'declare const exports: object;' }],
    [
      'WorkerEntrypointを継がないクラス',
      { bot: `export class Service { start(id: string) {} }` },
    ],
    ['関数を渡す呼出', { argument: '() => {}' }],
  ])('自身の入口に見える%sは未解決に残す', (_case, options) => {
    expect(ownEntrypointResolution(options)).toMatchObject({
      kind: 'unresolved',
    });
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
      'const chooseBucket = () => { if (flag) return getBucket(); return other; }; const bucket = chooseBucket();',
      'bucket',
    ],
    [
      'envの書き換え',
      'const { env } = getCloudflareContext(); env.BUCKET = other; const bucket = (env as Env).BUCKET;',
      'bucket',
    ],
    [
      'バケットのメソッドの書き換え',
      'const bucket = getBucket(); bucket.put = other.put;',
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
      'getCloudflareContext().env.BUCKET = other; const bucket = getBucket();',
      'bucket',
    ],
    [
      '別の分割代入で取得したenvの書き換え',
      'const { env: anotherEnv } = getCloudflareContext(); anotherEnv.BUCKET = other; const bucket = getBucket();',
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
    const resolution = resolutionOf(
      `
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { getCloudflareContext as fakeContext } from './fake';
type Env = { BUCKET: R2Bucket };
declare const other: R2Bucket;
declare const flag: boolean;
declare function consume(value: object): void;
const getBucket = () => { const { env } = getCloudflareContext(); return (env as Env).BUCKET; };
${declaration}
const handler = (supplied: R2Bucket) => { ${receiver}.put('key', 'value'); };
const observed = [handler];`,
      {
        ...externalLibrary,
        'src/fake.ts': `import { getCloudflareContext as realContext } from '@opennextjs/cloudflare'; export function getCloudflareContext() { return realContext(); }`,
      },
    );
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });
});

describe('値を計算するだけの呼出', () => {
  it('標準の値の計算・ramdaの判定・フォームの状態の変更を、到達先のない処理として通す', () => {
    const resolution = resolutionOf(`
import { isNil } from 'ramda';
import { useForm } from 'react-hook-form';
import { save } from './actions';
const { register, reset, setError } = useForm();
const handler = async (content: string, items: string[]) => {
  register('content');
  const body = new FormData();
  body.set('content', content.trim());
  body.set('at', new Date().toISOString());
  if (isNil(content) || !Boolean(content)) setError('content', { message: '必須' });
  if (items.some((item) => item === content)) return;
  await save();
  reset();
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('useFieldArrayの並びの変更を、到達先のない処理として通す', () => {
    const resolution = resolutionOf(`
import { useFieldArray } from 'react-hook-form';
import { save } from './actions';
const { append, move, remove } = useFieldArray();
const handler = async () => {
  append('general');
  move(0, 1);
  remove(0);
  await save();
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('自作のmoveは、useFieldArrayのmoveとして扱わない', () => {
    const resolution = resolutionOf(`
import { save } from './actions';
declare function useFieldArray(): { move(from: number, to: number): void };
const { move } = useFieldArray();
const handler = () => { move(0, 1); void save(); };
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('標準の数値の計算とURLの組み立てを、到達先のない処理として通す', () => {
    const resolution = resolutionOf(`
import { save } from './actions';
const handler = async (width: number, path: string) => {
  const left = Math.round(width / 2);
  const { pathname } = new URL(path, 'https://example.invalid');
  await save();
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('同じ名前でも自作のMathのメソッドは、到達先のない処理として扱わない', () => {
    const resolution = resolutionOf(`
import { save } from './actions';
interface Math { round(value: number): number }
declare const Math: Math;
const handler = (width: number) => { Math.round(width); void save(); };
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('その場の関数を受け取る呼出は、関数の中の操作もたどる', () => {
    const resolution = resolutionOf(`
import { save } from './actions';
const handler = (items: string[]) => {
  items.forEach(() => { void save(); });
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('待つだけのPromiseは到達先のない処理として通し、渡したその場の関数の中の操作はたどる', () => {
    const wait = (body: string) =>
      resolutionOf(`
import { save } from './actions';
const handler = () => { void Promise.race([new Promise((resolve) => { ${body} })]); };
const observed = [handler];`);
    expect(wait('setTimeout(() => resolve(), 10)')).toEqual({ kind: 'local' });
    expect(wait('save(); resolve();')).toEqual({
      kind: 'resolved',
      targetIds: [SAVE],
    });
  });

  it('名前で渡した関数は、呼び先で何が走るか分からないので確定しない', () => {
    const resolution = resolutionOf(`
import { save } from './actions';
const run = () => { void save(); };
const handler = (items: string[]) => { items.forEach(run); };
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('遷移を起こしうる標準の型のメソッドは確定しない', () => {
    const resolution = resolutionOf(`
const handler = () => { location.assign('/'); };
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('ramda以外のisNilやフォームの外のresetは、到達先のない呼出として扱わない', () => {
    const resolution = resolutionOf(
      `
import { isNil, form } from 'other-package';
const handler = (value: string) => {
  if (isNil(value)) form.reset();
};
const observed = [handler];`,
      {
        'node_modules/other-package/index.d.ts': `
export declare function isNil(value: unknown): boolean;
export declare const form: { reset(): void };`,
      },
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });
});

describe('画面内の状態やDOMだけを変える呼出', () => {
  it.each([
    ['setTimeout', 'execute'],
    ['setInterval', 'execute'],
    ['setTimeout', '() => save()'],
    ['setInterval', '() => save()'],
  ])('%sに渡した%sのActionを追う', (schedule, callback) => {
    const resolution = resolutionOf(`
import { save } from './actions';
const handler = () => {
  const execute = () => save();
  ${schedule}(${callback}, 100);
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('標準タイマーの解除と正規routerのrefreshをlocalとして扱う', () => {
    const resolution = resolutionOf(`
import { useRouter } from 'next/navigation';
const router = useRouter();
const handler = () => {
  clearTimeout(1);
  clearInterval(2);
  router.refresh();
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'local' });
  });

  it.each([
    [
      'declare function setTimeout(fn: () => void, delay: number): void;',
      '() => save()',
    ],
    ['declare const execute: () => void;', 'execute'],
  ])('タイマーの供給元を確定できない場合は未解決に残す %s', (declaration, callback) => {
    const resolution = resolutionOf(`
import { save } from './actions';
${declaration}
const handler = () => {
  setTimeout(${callback}, 100);
};
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('Nextの合図を投げ直すunstable_rethrowを、到達先のない処理として通す', () => {
    const resolution = resolutionOf(`
import { unstable_rethrow } from 'next/navigation';
import { save } from './actions';
const handler = async () => {
  try { await save(); } catch (error) { unstable_rethrow(error); }
};
const observed = [handler];`);
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('自作のunstable_rethrowは未解決に残す', () => {
    const resolution = resolutionOf(`
import { save } from './actions';
declare function unstable_rethrow(error: unknown): void;
const handler = async () => {
  try { await save(); } catch (error) { unstable_rethrow(error); }
};
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('自作routerのrefreshは未解決に残す', () => {
    const resolution = resolutionOf(`
declare function useRouter(): { refresh(): void };
const router = useRouter();
const handler = () => router.refresh();
const observed = [handler];`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('自作useRouterから分割代入したrefreshは未解決に残す', () => {
    const resolution = resolutionOf(`
declare function useRouter(): { refresh(): void };
const { refresh } = useRouter();
const handler = () => refresh();
const observed = [handler];`);
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it('Nodeの宣言しか持たないsetTimeoutは標準タイマーとみなさない', () => {
    const resolution = resolutionOf(
      `
import { save } from './actions';
const handler = () => setTimeout(() => save(), 100);
const observed = [handler];`,
      {
        'lib.d.ts':
          '/// <reference no-default-lib="true"/>\ninterface Function {}',
        'node_modules/@types/node/timers.d.ts':
          'declare function setTimeout(callback: () => void, delay: number): number;',
      },
    );
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it('標準の宣言にNodeとCloudflare Workersの型宣言が重なるタイマーを追う', () => {
    const declaration =
      'declare function setTimeout(callback: () => void, delay: number): number;\ndeclare function clearTimeout(timer: number): void;';
    const resolution = resolutionOf(
      `
import { save } from './actions';
const handler = () => {
  clearTimeout(1);
  setTimeout(() => save(), 100);
};
const observed = [handler];`,
      {
        'node_modules/@types/node/timers.d.ts': declaration,
        'node_modules/@cloudflare/workers-types/index.d.ts': declaration,
      },
    );
    expect(resolution).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it('型宣言のパッケージ以外が重ねたタイマーの宣言は標準タイマーとみなさない', () => {
    const resolution = resolutionOf(
      `
import { save } from './actions';
const handler = () => setTimeout(() => save(), 100);
const observed = [handler];`,
      {
        'node_modules/timer-shim/index.d.ts':
          'declare function setTimeout(callback: () => void, delay: number): number;',
      },
    );
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it('標準Window型でも自作windowのsetTimeoutは未解決に残す', () => {
    const resolution = resolutionOf(
      `
import { save } from './actions';
const window: Window = { setTimeout: () => 0 };
const handler = () => window.setTimeout(() => save(), 100);
const observed = [handler];`,
      {
        'lib.d.ts': `${library['lib.d.ts']}
interface Window { setTimeout(callback: () => void, delay: number): number }`,
      },
    );
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it('標準queueMicrotaskはタイマーとみなさず未解決に残す', () => {
    const resolution = resolutionOf(
      `
import { save } from './actions';
const handler = () => queueMicrotask(() => save());
const observed = [handler];`,
      {
        'lib.d.ts': `${library['lib.d.ts']}
declare function queueMicrotask(callback: () => void): void;`,
      },
    );
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it('供給元が既知でもタイマーに渡したpropのプロパティ参照は未解決に残す', () => {
    const { candidate, find, resolve } = setup(
      `
import { save } from './actions';
function Owner(props: { onSave: () => void }) {
  const handler = () => setTimeout(props.onSave, 100);
  const observed = [handler, save];
  return observed;
}`,
      library,
    );
    const property = find(
      (node): node is ts.PropertyAccessExpression =>
        ts.isPropertyAccessExpression(node) &&
        node.getText() === 'props.onSave',
    );
    const supplied = candidate(1).value;
    const { bindings, diagnostics } = resolve(
      [candidate(0)],
      (_frame, reference) => (reference === property ? supplied : undefined),
    );
    expect(bindings[0]?.branches[0]?.resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
    });
    expect(diagnostics.map(({ code }) => code)).toEqual([
      'SURFACE_CALLBACK_UNKNOWN',
    ]);
  });

  it.each([
    'let',
    'const',
  ])('再代入された%sのタイマー関数を旧Actionへ結ばない', (declaration) => {
    // const への型エラーになる代入も、抽出時には旧初期値を信頼しない。
    const resolution = resolutionOf(`
import { save, invalid } from './actions';
${declaration} execute = save;
execute = invalid;
const handler = () => setTimeout(execute, 100);
const observed = [handler];`);
    expect(resolution).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
      diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
    });
  });

  it.each([
    ['Reactのイベント', 'event.preventDefault(); event.stopPropagation();'],
    ['DOM refのフォーカス', 'ref.current?.focus(); ref.current?.blur();'],
    ['nuqsの複数パラメーターの更新', 'setParams({ q });'],
    ['nuqsの単一パラメーターの更新', 'setQuery(() => q);'],
    ['楽観的状態の更新', 'addOptimistic(q);'],
    ['数値を渡す状態の更新', 'setX(1);'],
  ])('%sはlocalになる', (_case, operation) => {
    const resolution = resolutionOf(
      `
import { useOptimistic, useRef, useState, type FormEvent } from 'react';
import { useQueryState, useQueryStates } from 'nuqs';
const ref = useRef<HTMLInputElement>(null);
const field = <input ref={ref} />;
const [, setParams] = useQueryStates({ q: '' }, { shallow: false });
const [, setQuery] = useQueryState('q', { shallow: true });
const [, addOptimistic] = useOptimistic('', (previous, next: string) => next);
const [, setX] = useState<unknown>(0);
const handler = (event: FormEvent, q: string) => { ${operation} };
const observed = [handler];`,
      {
        ...reactLibrary,
        'node_modules/nuqs/index.d.ts': nuqsTypes,
      },
    );
    expect(resolution).toEqual({ kind: 'local' });
  });

  it('別パッケージの同名フックのセッターは未解決に残す', () => {
    const resolution = resolutionOf(
      `
import { useQueryStates } from 'other-package';
const [, setParams] = useQueryStates({ q: '' }, { shallow: false });
const handler = (q: string) => { setParams({ q }); };
const observed = [handler];`,
      { 'node_modules/other-package/index.d.ts': nuqsTypes },
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it.each([
    ['初期化関数', 'useState(makeInit);'],
    ['更新関数', 'setX(update);'],
  ])('名前で渡したReactの状態の%sは未解決に残す', (_case, operation) => {
    const resolution = resolutionOf(
      `
import { useState } from 'react';
const makeInit = () => 0;
const [, setX] = useState(0);
const update = (previous: number) => previous + 1;
const handler = () => { ${operation} };
const observed = [handler];`,
      reactLibrary,
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it.each([
    'any',
    'unknown',
    'T',
  ])('%sの値を渡した状態の更新は未解決に残す', (type) => {
    const resolution = resolutionOf(
      `
import { useState } from 'react';
const [, setX] = useState<unknown>(0);
function handler<T>(value: ${type}) { setX(value); }
const observed = [handler];`,
      reactLibrary,
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('別パッケージの同名イベントメソッドは未解決に残す', () => {
    const resolution = resolutionOf(
      `
import type { OtherEvent } from 'other-package';
const handler = (x: OtherEvent) => { x.preventDefault(); };
const observed = [handler];`,
      {
        'node_modules/other-package/index.d.ts':
          'export interface OtherEvent { preventDefault(): void }',
      },
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('ユーザー定義のグローバル宣言が併合されたDOM型は未解決に残す', () => {
    const resolution = resolutionOf(
      `
import { useRef } from 'react';
const ref = useRef<HTMLInputElement>(null);
const field = <input ref={ref} />;
const handler = () => { ref.current?.focus(); };
const observed = [handler];`,
      {
        ...reactLibrary,
        'src/dom-augmentation.d.ts': `export {};
declare global {
  interface HTMLElement { userMarker: string }
}`,
      },
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('標準のfocusを継承していても、同名のユーザー定義型は未解決に残す', () => {
    const resolution = resolutionOf(
      `
import { useRef } from 'react';
interface HTMLElement extends HTMLOrSVGElement { marker: string }
declare var HTMLElement: { prototype: HTMLElement; new (): HTMLElement };
const ref = useRef<HTMLElement>(null);
const field = <div ref={ref} />;
const handler = () => { ref.current?.focus(); };
const observed = [handler];`,
      reactLibrary,
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it.each([
    ['useRef以外のオブジェクト', 'const ref = { current: element };', ''],
    [
      'currentへの書き込み',
      'const ref = useRef<HTMLInputElement>(null); ref.current = element;',
      'return <input ref={ref} />;',
    ],
    [
      '分割代入によるcurrentへの書き込み',
      'const ref = useRef<HTMLInputElement>(null); [ref.current] = [element];',
      'return <input ref={ref} />;',
    ],
    [
      'DOM要素の一部だけを取り出した型',
      "const ref = useRef<Pick<HTMLElement, 'focus'>>(null);",
      '',
    ],
    [
      'useImperativeHandleでの差し替え',
      "const ref = useRef<Pick<HTMLElement, 'focus'>>(null);",
      'return <Imperative handle={ref} />;',
    ],
    [
      'コンポーネントのref属性',
      'const ref = useRef<HTMLInputElement>(null);',
      'return <Field ref={ref} />;',
    ],
  ])('%sのfocusは未解決に残す', (_case, declaration, render) => {
    const resolution = resolutionOf(
      `
import { useImperativeHandle, useRef, type RefObject } from 'react';
import { save } from './actions';
function Owner(element: HTMLInputElement) {
  ${declaration}
  const handler = () => { ref.current?.focus(); };
  const observed = [handler];
  ${render}
}
function Imperative({ handle }: { handle: RefObject<Pick<HTMLElement, 'focus'>> }) {
  useImperativeHandle(handle, () => ({ focus: () => save() }));
  return null;
}
function Field({ ref }: { ref: RefObject<HTMLInputElement> }) {
  return <input ref={ref} />;
}`,
      reactLibrary,
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });
});
