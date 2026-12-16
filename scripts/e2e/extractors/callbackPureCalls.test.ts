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
};`,
  'node_modules/next/navigation.d.ts':
    'export declare function useRouter(): { refresh(): void };',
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
