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
interface Location { assign(url: string): void }
declare var location: Location;`,
  'node_modules/ramda/index.d.ts':
    'export declare function isNil(value: unknown): value is null | undefined;',
  'node_modules/react-hook-form/index.d.ts': `
export declare function useForm(): {
  handleSubmit(valid: () => void, invalid?: () => void): (event?: unknown) => void;
  reset(values?: unknown): void;
  setError(name: string, error: { message: string }): void;
};`,
};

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
const { reset, setError } = useForm();
const handler = async (content: string, items: string[]) => {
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
