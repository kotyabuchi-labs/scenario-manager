import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractDependencies } from './dependencies';

const lib = `/// <reference no-default-lib="true"/>
interface Function { bind(this: Function, thisArg: unknown, ...args: unknown[]): any; call(this: Function, thisArg: unknown, ...args: unknown[]): any }
interface CallableFunction extends Function {}
interface NewableFunction extends Function {}
interface Object {}
interface RegExp {}
interface Number {}
interface IArguments {}
interface Boolean {}
interface String {}
interface Array<T> { length: number }
interface PromiseLike<T> {}
interface Promise<T> {}
interface PromiseConstructor {
  new <T>(executor: (resolve: (value: T) => void, reject: (reason?: unknown) => void) => void): Promise<T>;
}
declare var Promise: PromiseConstructor;
interface ErrorConstructor { new (message?: string): Error }
interface Error { message: string }
declare var Error: ErrorConstructor;
`;

const extract = (files: Record<string, string>) => {
  const context = createSourceFixture({ 'lib.d.ts': lib, ...files });
  return extractDependencies(context, createSourceIndex(context));
};
const unresolvedLines = (
  result: ReturnType<typeof extract>,
  file: string,
  code = 'UNRESOLVED_CALL',
) =>
  result.diagnostics
    .filter((item) => item.code === code && item.source?.file === file)
    .map((item) => item.source?.line);
const callsTo = (result: ReturnType<typeof extract>, to: string) =>
  result.edges.filter((edge) => edge.kind === 'calls' && edge.to === to);

describe('const objectのメソッドの呼び出し', () => {
  it('同じファイルとimportしたconst objectのメソッドへcalls辺を張る', () => {
    const result = extract({
      'src/keys.ts': `
        type Parser = { parse: (text: string) => string };
        export const parser: Parser = {
          parse: (text) => text,
        };
        export const keys = {
          all: ['all'],
          list: (id: string) => ['list', id] as const,
          detail(id: string) { return ['detail', id] as const; },
        };
      `,
      'src/use.ts': `
        import { keys, parser } from './keys';
        export const run = (id: string) => {
          keys.list(id);
          keys.detail(id);
          return parser.parse(id);
        };
      `,
    });
    expect(unresolvedLines(result, 'src/use.ts')).toEqual([]);
    const from = 'function:src/use.ts#run';
    for (const to of [
      'function:src/keys.ts#keys/list',
      'function:src/keys.ts#keys/detail',
      'function:src/keys.ts#parser/parse',
    ])
      expect(callsTo(result, to).map((edge) => edge.from)).toEqual([from]);
  });

  it('プロパティに書き込みのあるobjectのメソッドは未解決に残す', () => {
    const result = extract({
      'src/keys.ts': `
        export const keys = { list: (id: string) => id };
        export const replace = () => { keys.list = (id: string) => id + '!'; };
      `,
      'src/use.ts': `
        import { keys } from './keys';
        export const run = () => keys.list('a');
      `,
    });
    expect(unresolvedLines(result, 'src/use.ts')).toEqual([3]);
  });

  it.each([
    [
      '関数に渡す',
      `const mutate = (target: { list: unknown }) => { target.list = 0; };
        export const replace = () => mutate(keys);`,
    ],
    [
      '添字で書き込む',
      `export const replace = () => { keys['list'] = (id: string) => id + '!'; };`,
    ],
    [
      '別名を通して書き込む',
      `const alias = keys;
        export const replace = () => { alias.list = (id: string) => id + '!'; };`,
    ],
  ])('objectを%s形があれば未解決に残す', (_name, write) => {
    const result = extract({
      'src/keys.ts': `
        export const keys = { list: (id: string) => id };
        ${write}
      `,
      'src/use.ts': `
        import { keys } from './keys';
        export const run = () => keys.list('a');
      `,
    });
    expect(unresolvedLines(result, 'src/use.ts')).toEqual([3]);
  });

  it('letで宣言したobjectのメソッドは未解決に残す', () => {
    const result = extract({
      'src/keys.ts': `
        let keys = { list: (id: string) => id };
        export const run = () => keys.list('a');
      `,
    });
    expect(unresolvedLines(result, 'src/keys.ts')).toEqual([3]);
  });
});

describe('関数の.bind', () => {
  it('importした関数の.bindは元の関数へのuses辺にし、束ねた値の呼び出しは元の関数へ結ぶ', () => {
    const result = extract({
      'src/actions.ts': `
        export async function apply(id: string, input: string) { return id + input; }
      `,
      'src/view.ts': `
        import { apply } from './actions';
        export const view = (id: string) => {
          const bound = apply.bind(null, id);
          return bound('x');
        };
      `,
    });
    expect(unresolvedLines(result, 'src/view.ts')).toEqual([]);
    const target = 'function:src/actions.ts#apply';
    expect(
      result.edges.some(
        (edge) =>
          edge.kind === 'uses' &&
          edge.from === 'function:src/view.ts#view' &&
          edge.to === target &&
          edge.source.line === 4,
      ),
    ).toBe(true);
    expect(callsTo(result, target).map((edge) => edge.source.line)).toEqual([
      5,
    ]);
  });

  it('call・apply・添字の.bindと、再代入される関数の.bindは未解決に残す', () => {
    const result = extract({
      'src/view.ts': `
        function act(id: string) { return id; }
        let swap = (id: string) => id;
        export const view = () => {
          act.call(null, 'a');
          act['bind'](null, 'a');
          swap.bind(null, 'a');
          swap = (id: string) => id + '!';
        };
      `,
    });
    expect(unresolvedLines(result, 'src/view.ts')).toEqual([5, 6, 7]);
  });
});

describe('new Promiseのexecutorの引数', () => {
  it('標準libのPromiseに渡したexecutorのresolve・rejectを信頼する', () => {
    const result = extract({
      'src/image.ts': `
        export const load = () =>
          new Promise<string>((resolve, reject) => {
            resolve('ok');
            reject(new Error('ng'));
          });
      `,
    });
    expect(unresolvedLines(result, 'src/image.ts')).toEqual([]);
  });

  it('自作のPromiseに渡したexecutorの引数は未解決に残す', () => {
    const result = extract({
      'src/image.ts': `
        class Promise<T> {
          constructor(executor: (resolve: (value: T) => void) => void) { executor(() => {}); }
        }
        export const load = () => new Promise<string>((resolve) => { resolve('ok'); });
      `,
    });
    expect(unresolvedLines(result, 'src/image.ts')).toContain(5);
  });

  it('this引数を持つexecutorは、引数の位置が決まらないので未解決に残す', () => {
    const result = extract({
      'src/image.ts': `
        export const load = () =>
          new Promise<string>(function (this: void, resolve, reject) {
            resolve('ok');
            reject(new Error('ng'));
          });
      `,
    });
    expect(unresolvedLines(result, 'src/image.ts')).toEqual([4, 5]);
  });
});

describe('jotaiのwriteのget・set', () => {
  const jotai = {
    'node_modules/jotai/index.d.ts': `
      export interface Atom<T> { read: T }
      export type Getter = <T>(atom: Atom<T>) => T;
      export type Setter = <T>(atom: Atom<T>, value: T) => void;
      export function atom<T>(initial: T): Atom<T>;
      export function atom<T, A>(read: null, write: (get: Getter, set: Setter, arg: A) => void): Atom<T>;
    `,
  };

  it('primitive atomを読む・書くget・setを信頼する', () => {
    const result = extract({
      ...jotai,
      'src/store.ts': `
        import { atom } from 'jotai';
        export const messagesAtom = atom<string[]>([]);
        export const actionsAtom = atom<null, string>(null, (get, set, message) => {
          const current = get(messagesAtom);
          set(messagesAtom, [...current, message]);
        });
      `,
    });
    expect(unresolvedLines(result, 'src/store.ts')).toEqual([]);
  });

  it('派生したatomへのsetは未解決に残す', () => {
    const result = extract({
      ...jotai,
      'src/store.ts': `
        import { atom } from 'jotai';
        export const writer = atom<null, string>(null, () => {});
        export const actionsAtom = atom<null, string>(null, (_get, set, message) => {
          set(writer, message);
        });
      `,
    });
    expect(unresolvedLines(result, 'src/store.ts')).toEqual([5]);
  });
});

describe('動的importの分割代入', () => {
  it('固定の指定子のimportから取り出した関数の呼び出しを、export先の関数へ結ぶ', () => {
    const result = extract({
      'src/logger.ts': 'export const setup = async () => {};',
      'src/boot.ts': `
        export const register = async () => {
          const { setup } = await import('./logger');
          await setup();
        };
      `,
    });
    expect(unresolvedLines(result, 'src/boot.ts')).toEqual([]);
    expect(
      callsTo(result, 'function:src/logger.ts#setup').map((edge) => edge.from),
    ).toEqual(['function:src/boot.ts#register']);
  });

  it('letで受けた値は未解決に残す', () => {
    const result = extract({
      'src/logger.ts': 'export const setup = async () => {};',
      'src/boot.ts': `
        export const register = async () => {
          let { setup } = await import('./logger');
          setup = async () => {};
          await setup();
        };
      `,
    });
    expect(unresolvedLines(result, 'src/boot.ts')).toEqual([5]);
  });
});

describe('副作用のためのCSSのimport', () => {
  it('同じプロジェクトにあるCSSファイルの副作用importを診断しない', () => {
    const result = extract({
      'src/app/globals.css': 'body {}',
      'src/app/layout.ts': "import './globals.css';\nexport const x = 1;",
    });
    expect(
      unresolvedLines(result, 'src/app/layout.ts', 'UNRESOLVED_IMPORT'),
    ).toEqual([]);
  });

  it('無いCSSファイルと、名前を受けるCSSのimportは未解決に残す', () => {
    const result = extract({
      'src/app/layout.ts':
        "import './missing.css';\nimport styles from './other.css';\nexport const x = styles;",
      'src/app/other.css': 'body {}',
    });
    expect(
      unresolvedLines(result, 'src/app/layout.ts', 'UNRESOLVED_IMPORT'),
    ).toEqual([1, 2]);
  });
});

describe('関数が返した関数の呼び出し', () => {
  it('returnが1つの関数式の関数の戻り値をconstで受けて呼ぶと、返した関数へ結ぶ', () => {
    const result = extract({
      'src/observe.ts': `
        export const observe = (target: string) => {
          const stop = () => target;
          return () => { stop(); };
        };
      `,
      'src/use.ts': `
        import { observe } from './observe';
        export const run = () => {
          const stop = observe('a');
          stop();
        };
      `,
    });
    expect(unresolvedLines(result, 'src/use.ts')).toEqual([]);
    const calls = result.edges.filter(
      (edge) =>
        edge.kind === 'calls' &&
        edge.from === 'function:src/use.ts#run' &&
        edge.source.line === 5,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]?.to).toMatch(/^function:src\/observe\.ts#observe\//u);
    expect(result.nodes.some((node) => node.id === calls[0]?.to)).toBe(true);
  });

  it('returnが2つの関数の戻り値は未解決に残す', () => {
    const result = extract({
      'src/observe.ts': `
        export const observe = (flag: boolean) => {
          if (flag) return () => 1;
          return () => 2;
        };
      `,
      'src/use.ts': `
        import { observe } from './observe';
        export const run = () => {
          const stop = observe(true);
          stop();
        };
      `,
    });
    expect(unresolvedLines(result, 'src/use.ts')).toEqual([5]);
  });
});
