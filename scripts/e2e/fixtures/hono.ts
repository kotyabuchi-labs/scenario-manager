/** hono の型のうち、抽出が見る宣言の形だけを写したもの（クラスのプロパティとメソッド）。 */
export const HONO_LIBRARY = {
  'lib.d.ts': `/// <reference no-default-lib="true"/>
interface Array<T> { [index: number]: T; length: number }
interface PromiseLike<T> { then(done: (value: T) => unknown): PromiseLike<unknown> }
interface Promise<T> { then(done: (value: T) => unknown): Promise<unknown> }
interface Function { bind(this: Function, value: unknown, ...rest: unknown[]): Function }
interface CallableFunction extends Function {}`,
  'node_modules/hono/index.d.ts': `
export declare class HonoRequest { param(name: string): string; json(): Promise<unknown> }
export declare class Context { req: HonoRequest; json(value: unknown, status?: number): Response }
export type Next = () => Promise<void>;
type Handler = (c: Context, next: Next) => unknown;
type Register = (path: string, ...handlers: Handler[]) => Hono;
export declare class Hono {
  get: Register; post: Register; put: Register; patch: Register; delete: Register; all: Register;
  use: (...handlers: (string | Handler)[]) => Hono;
  route(path: string, app: Hono): Hono;
  basePath(path: string): Hono;
  mount(path: string, handler: unknown): Hono;
}`,
  'node_modules/hono/client/index.d.ts': `
export interface ClientResponse { ok: boolean; json(): Promise<unknown> }
export declare function parseResponse(response: Promise<ClientResponse>): Promise<unknown>;
type Call = (args?: unknown) => Promise<ClientResponse>;
export interface Client { [key: string]: Client & Call }
export declare const hc: <T>(base: string) => Client;`,
};
