import { describe, expect, it } from 'vitest';

import { createSurfaceCallbackFixture } from '../fixtures/surfaceCallbacks';

const jotaiTypes = `
type Getter = <Value>(atom: Atom<Value>) => Value;
type Setter = <Args extends unknown[]>(atom: WritableAtom<unknown, Args>, ...args: Args) => void;
type Atom<Value> = { read: (get: Getter) => Value };
type WritableAtom<Value, Args extends unknown[]> = Atom<Value> & {
  write: (get: Getter, set: Setter, ...args: Args) => void;
};
export declare function atom<Value, Args extends unknown[]>(
  read: (get: Getter) => Value, write: (get: Getter, set: Setter, ...args: Args) => void,
): WritableAtom<Value, Args>;
export declare function atom<Value, Args extends unknown[]>(
  initial: Value, write: (get: Getter, set: Setter, ...args: Args) => void,
): WritableAtom<Value, Args>;
export declare function atom<Value>(read: (get: Getter) => Value): Atom<Value>;
export declare function atom<Value>(initial: Value): WritableAtom<Value, [Value | ((previous: Value) => Value)]>;
export declare function useSetAtom<Args extends unknown[]>(atom: WritableAtom<unknown, Args>): (...args: Args) => void;
export declare function useAtom<Value, Args extends unknown[]>(atom: WritableAtom<Value, Args>): [Value, (...args: Args) => void];
`;

const fixtureTypes = {
  'node_modules/jotai/index.d.ts': jotaiTypes,
  'node_modules/ulid/index.d.ts': `
export declare function ulid(): string;
export declare function monotonicFactory(): () => string;
`,
  'lib.d.ts': `/// <reference no-default-lib="true"/>
interface Array<T> {
  [index: number]: T;
  length: number;
  filter(predicate: (value: T) => unknown): T[];
}
interface DateConstructor { now(): number }
declare var Date: DateConstructor;
declare function fetch(url: string): object;
`,
};

const listAtom = 'const a = atom<string[]>([]);';
const appendAtom =
  'const w = atom(null, (get, set, v: string) => { set(a, [...get(a), v]); });';

const resolutionOf = (
  atoms: string,
  {
    binding = 'const dispatch = useSetAtom(w);',
    atomModule = 'jotai',
    files = {},
  }: {
    binding?: string;
    atomModule?: string;
    files?: Record<string, string>;
  } = {},
) => {
  const { candidate, resolve } = createSurfaceCallbackFixture(
    `
import { atom } from '${atomModule}';
import { useAtom, useSetAtom } from 'jotai';
${atoms}
function Owner() {
  ${binding}
  const onClick = () => { dispatch('追加'); };
  const observed = [onClick];
  return <button onClick={onClick} />;
}`,
    { ...fixtureTypes, ...files },
  );
  const { bindings } = resolve([candidate(0)]);
  return bindings[0]?.branches[0]?.resolution;
};

describe('Jotai の書き込み atom を呼ぶ onClick', () => {
  it.each([
    ['useSetAtom', 'const dispatch = useSetAtom(w);'],
    ['useAtom の第2要素', 'const [, dispatch] = useAtom(w);'],
  ])('%s のセッターで primitive atom を更新すると local になる', (_, binding) => {
    expect(resolutionOf(`${listAtom} ${appendAtom}`, { binding })).toEqual({
      kind: 'local',
    });
  });

  it('ulid と Date.now と配列の filter で値を作る write は local になる', () => {
    const resolution = resolutionOf("import { w } from './atoms';", {
      files: {
        'src/atoms.ts': `
import { atom } from 'jotai';
import { ulid as createId } from 'ulid';
const a = atom<{ id: string; value: string; createdAt: number }[]>([]);
export const w = atom(null, (read, update, value: string) => {
  const entries = read(a).filter((entry) => entry.value !== value);
  update(a, [...entries, { id: createId(), value, createdAt: Date.now() }]);
});`,
      },
    });
    expect(resolution).toEqual({ kind: 'local' });
  });

  it.each([
    ['プロジェクトの関数', 'const build = () => "value";', 'build();'],
    ['Action', "import { save } from './actions';", 'save();'],
    ['fetch', '', 'fetch("/api/data");'],
    ['別パッケージの ulid', "import { ulid } from 'other-package';", 'ulid();'],
    ['プロジェクトの ulid', 'const ulid = () => "id";', 'ulid();'],
    [
      'ulid の monotonicFactory',
      "import { monotonicFactory } from 'ulid';",
      'monotonicFactory();',
    ],
    [
      'filter のコールバック内の fetch',
      '',
      'get(a).filter(() => fetch("/api/data"));',
    ],
  ])('write が %s を呼ぶと未解決に残す', (_, declaration, operation) => {
    const resolution = resolutionOf(
      `
${declaration}
${listAtom}
const w = atom(null, (get, set, v: string) => {
  ${operation}
  set(a, [...get(a), v]);
});`,
      {
        files: {
          'node_modules/other-package/index.d.ts':
            'export declare function ulid(): string;',
        },
      },
    );
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it.each([
    [
      'set で書き込み atom を操作する',
      'const derived = atom(null, (_get, set, v: string) => set(a, [v]));',
      'set(derived, v);',
    ],
    [
      'get で読み取り atom を操作する',
      'const derived = atom((get) => get(a));',
      'get(derived);',
    ],
  ])('write が %s 場合は未解決に残す', (_, declaration, operation) => {
    const resolution = resolutionOf(`
${listAtom}
${declaration}
const w = atom(null, (get, set, v: string) => { ${operation} });
`);
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it.each([
    [
      'write を識別子で渡した',
      'const write = () => {}; const w = atom(null, write);',
    ],
    [
      '第1引数が null ではない',
      'const w = atom((get) => get(a), (_get, set, v: string) => set(a, [v]));',
    ],
    ['let で宣言した', appendAtom.replace('const w', 'let w')],
  ])('%s atom のセッターは未解決に残す', (_, declaration) => {
    expect(resolutionOf(`${listAtom} ${declaration}`)).toMatchObject({
      kind: 'unresolved',
    });
  });

  it('別パッケージの atom で作った書き込み atom は未解決に残す', () => {
    const resolution = resolutionOf(`${listAtom} ${appendAtom}`, {
      atomModule: 'other-package',
      files: { 'node_modules/other-package/index.d.ts': jotaiTypes },
    });
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });

  it('別ファイルで再代入された書き込み atom は未解決に残す', () => {
    const resolution = resolutionOf("import { w } from './atoms';", {
      files: {
        'src/atoms.ts': `
import { atom } from 'jotai';
${listAtom}
export ${appendAtom}
`,
        'src/replaceAtom.ts': `
import { atom } from 'jotai';
import { w as original } from './atoms';
original = atom(null, (_get, _set, _v: string) => { fetch('/api/data'); });
`,
      },
    });
    expect(resolution).toMatchObject({ kind: 'unresolved' });
  });
});
