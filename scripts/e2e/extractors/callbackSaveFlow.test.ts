import { describe, expect, it } from 'vitest';

import {
  SAVE,
  createSurfaceCallbackFixture as setup,
} from '../fixtures/surfaceCallbacks';

const UPLOAD = 'api:POST /api/upload';
const UPLOADED = 'api:GET /api/upload';

const library = {
  'lib.d.ts': `/// <reference no-default-lib="true"/>
interface Function { bind(this: Function, value: unknown, ...rest: unknown[]): Function }
interface CallableFunction extends Function {}
interface Array<T> { length: number }
interface JSON { stringify(value: unknown, replacer?: unknown): string; parse(text: string): unknown }
declare var JSON: JSON;
interface ObjectConstructor { keys(value: object): string[] }
declare var Object: ObjectConstructor;
interface Promise<T> { catch(onrejected: () => unknown): Promise<T> }
declare var URL: { revokeObjectURL(url: string): void };
declare function fetch(input: string, init?: { method?: string; body?: unknown }): Promise<unknown>;`,
  'src/ownRouter.ts': 'export interface AppRouterInstance { refresh(): void }',
  'node_modules/@logtape/logtape/index.d.ts':
    'export declare function getLogger(category: string[]): unknown; export declare function configure(options: object): Promise<void>;',
  'node_modules/ramda/index.d.ts':
    'export declare function equals(first: unknown, second: unknown): boolean;',
  'node_modules/next/navigation.d.ts':
    "export type { AppRouterInstance } from './dist/app-router'; import type { AppRouterInstance } from './dist/app-router'; export declare function useRouter(): AppRouterInstance;",
  'node_modules/next/dist/app-router.d.ts':
    'export interface AppRouterInstance { refresh(): void; push(path: string): void }',
  'node_modules/zod/index.d.ts': "export * as z from './v4/classic/schemas';",
  'node_modules/zod/v4/classic/schemas.d.ts': `
export interface _ZodType { refine(check: (value: string) => boolean): ZodType; safeParse(input: unknown): { success: boolean } }
export interface ZodType extends _ZodType {}
export declare function string(): ZodType;`,
};
const resolutionOf = (source: string, extra: Record<string, string> = {}) => {
  const { candidate, resolve } = setup(
    source,
    { ...library, ...extra },
    {},
    { [UPLOAD]: '/api/upload', [UPLOADED]: '/api/upload' },
  );
  return resolve([candidate(0)]).bindings[0]?.branches[0]?.resolution;
};
const UNKNOWN = {
  kind: 'unresolved',
  diagnostics: [{ code: 'SURFACE_CALLBACK_UNKNOWN' }],
};

describe('保存の前後にある、行き先を持たない処理', () => {
  const beside = (statement: string, declarations = '') =>
    resolutionOf(`
import { configure, getLogger } from '@logtape/logtape';
import { equals } from 'ramda';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { save } from './actions';
import type { AppRouterInstance } from 'next/navigation';
${declarations}
const router = useRouter();
const refetch = (received: AppRouterInstance) => { received.refresh(); };
const schema = z.string();
const handler = async (value: string, other: string) => { ${statement} await save(); };
const observed = [handler];`);

  it.each([
    ['渡されたルーターの取り直し', 'refetch(router);'],
    ['JSON への変換', 'JSON.parse(JSON.stringify(value));'],
    ['項目の名前の一覧', 'Object.keys({ value });'],
    ['2つの値の比較', 'if (equals(value, other)) return;'],
    ['選んだ画像の見本の片付け', 'URL.revokeObjectURL(value);'],
    ['ログの準備', "configure({}).catch(() => undefined); getLogger(['app']);"],
    ['自作の関数を通らない検証', 'schema.safeParse(value);'],
  ])('%sは、保存の行き先の邪魔をしない', (_case, statement) => {
    expect(beside(statement)).toEqual({ kind: 'resolved', targetIds: [SAVE] });
  });

  it.each([
    [
      '自作の型のルーターの refresh',
      'refetchOwn(own);',
      'interface OwnRouter { refresh(): void } declare const own: OwnRouter; const refetchOwn = (received: OwnRouter) => { received.refresh(); };',
    ],
    [
      '自作の、同じ名前の型のルーターの refresh',
      'refetchOwn(own);',
      "declare const own: import('./ownRouter').AppRouterInstance; const refetchOwn = (received: import('./ownRouter').AppRouterInstance) => { received.refresh(); };",
    ],
    [
      'その場で組み立てたルーターの refresh',
      'built.refresh();',
      "const built: AppRouterInstance = { refresh: () => { remove('x'); }, push: () => {} }; declare function remove(path: string): void;",
    ],
    [
      '変換の関数を渡した JSON.stringify',
      'JSON.stringify(value, replace);',
      'declare const replace: (() => void) | undefined;',
    ],
    [
      '名前で渡した、失敗のときの関数',
      'configure({}).catch(recover);',
      'declare const recover: (() => void) | undefined;',
    ],
    [
      '条件で選ぶ、失敗のときの関数',
      'configure({}).catch(value ? () => { save(); } : undefined);',
      '',
    ],
    [
      '自作の関数を通る検証',
      'checked.safeParse(value);',
      'const check = (value: string) => value.length > 0; const checked = z.string().refine(check);',
    ],
    [
      '検証の中で移動する処理',
      'moving.safeParse(value);',
      'const moving = z.string().refine((v) => { useRouter().push(v); return true; });',
    ],
    ['ログの準備に渡した関数', 'configure({ write: () => { save(); } });', ''],
    [
      '関数を呼んだ結果の比較',
      'if (equals(normalize(value), other)) return;',
      'const normalize = (value: string) => value;',
    ],
  ])('%sは未解決に残す', (_case, statement, declarations) => {
    expect(beside(statement, declarations)).toMatchObject(UNKNOWN);
  });
});

describe('URL を書いた fetch', () => {
  const fetching = (args: string, declarations = '') =>
    resolutionOf(`${declarations}
const handler = async () => { await fetch(${args}); };
const observed = [handler];`);

  it.each([
    ['方法を書いた', "'/api/upload', { method: 'POST', body: '' }", UPLOAD],
    [
      '方法の名前を引用符で囲んだ',
      "'/api/upload', { 'method': 'POST' }",
      UPLOAD,
    ],
    ['方法を書かない', "'/api/upload', { body: '' }", UPLOADED],
    ['URL だけの', "'/api/upload'", UPLOADED],
  ])('%s呼び出しを、アプリの API の入口につなぐ', (_case, args, target) => {
    expect(fetching(args)).toEqual({ kind: 'resolved', targetIds: [target] });
  });

  it.each([
    ['登録していない URL', "'/api/other', { method: 'POST' }", ''],
    ['登録していない方法', "'/api/upload', { method: 'PUT' }", ''],
    [
      '方法を変数で渡す',
      "'/api/upload', { method }",
      'declare const method: string;',
    ],
    [
      '方法が広げた値に入りうる',
      "'/api/upload', { ...init }",
      'declare const init: { method?: string };',
    ],
    [
      '自作の fetch',
      "'/api/upload'",
      'export {}; declare function fetch(url: string): void;',
    ],
  ])('%sは未解決に残す', (_case, args, declarations) => {
    expect(fetching(args, declarations)).toMatchObject({
      kind: 'unresolved',
      targetIds: [],
    });
  });
});

describe('探索の上限', () => {
  const longHelper = `export const send = () => { ${'1;'.repeat(1_100)} save(); };`;
  const sending = (file: string) =>
    resolutionOf(
      `import { send } from './${file}';
const handler = () => { send(); };
const observed = [handler];`,
      {
        [`src/${file}.ts`]: `import { save } from '${'../'.repeat(file.split('/').length - 1) || './'}actions';
${longHelper}`,
      },
    );

  it('どの保存も通る共通の処理は、上限に数えない', () => {
    expect(sending('lib/api/save')).toEqual({
      kind: 'resolved',
      targetIds: [SAVE],
    });
  });

  it('共通の処理も、枝分かれが増えすぎたら打ち切る', () => {
    const helpers = Array.from(
      { length: 20 },
      (_, n) => `const step${n} = () => { step${n + 1}(); step${n + 1}(); };`,
    ).join('\n');
    expect(
      resolutionOf(
        `import { send } from './lib/api/save';
const handler = () => { send(); };
const observed = [handler];`,
        {
          'src/lib/api/save.ts': `import { save } from '../../actions';
${helpers}
const step20 = () => { save(); };
export const send = () => { step0(); };`,
        },
      ),
    ).toMatchObject({
      kind: 'unresolved',
      diagnostics: [{ code: 'SURFACE_CALLBACK_TRUNCATED' }],
    });
  });

  it('画面の処理は、上限に数える', () => {
    expect(sending('lib/other')).toMatchObject({
      kind: 'unresolved',
      diagnostics: [{ code: 'SURFACE_CALLBACK_TRUNCATED' }],
    });
  });
});

describe('描いた木の中に無い Provider', () => {
  const opening = (providers: string, defaultValue = '() => {}') =>
    resolutionOf(
      `import { useContext } from 'react';
import { Context } from './context';
function Owner() {
  const open = useContext(Context);
  const handler = () => { open(); };
  const observed = [handler];
}`,
      {
        'node_modules/react/index.d.ts': `
export interface Context<T> { Provider: unknown; (props: { value: T }): unknown }
export declare function createContext<T>(value: T): Context<T>;
export declare function useContext<T>(context: Context<T>): T;`,
        'src/context.ts': `import { createContext } from 'react'; import { invalid } from './actions'; export const Context = createContext(${defaultValue});`,
        'src/layout.tsx': `
import { Context } from './context';
import { save, invalid } from './actions';
${providers}`,
      },
    );
  const provider = (name: string, action: string) =>
    `export const ${name} = () => { const open = () => { ${action}(); }; return <Context value={open} />; };`;

  it('アプリにただ1つなら、その値をたどる', () => {
    expect(opening(provider('Layout', 'save'))).toEqual({
      kind: 'resolved',
      targetIds: [SAVE],
    });
  });

  it('2つ以上あれば、どれか決められないので未解決に残す', () => {
    expect(
      opening(`${provider('Layout', 'save')}\n${provider('Other', 'invalid')}`),
    ).toMatchObject({ kind: 'unresolved', targetIds: [] });
  });

  it('Provider の外で使う既定の値が何かをするなら、未解決に残す', () => {
    expect(
      opening(provider('Layout', 'save'), '() => { invalid(); }'),
    ).toMatchObject({ kind: 'unresolved', targetIds: [] });
  });
});
