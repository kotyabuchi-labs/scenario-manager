import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractDependencies } from './dependencies';

const inspect = (source: string) => {
  const context = createSourceFixture({
    'src/memo.ts': source,
    'node_modules/@types/react/index.d.ts':
      'export function useCallback<T>(callback: T, deps: readonly unknown[]): T;',
  });
  return extractDependencies(context, createSourceIndex(context));
};

describe('React useCallbackの直接呼び出し', () => {
  it('実コールバックと本体の依存を結び、既存の依存と未知の呼び出しも保持する', () => {
    const result = inspect(`
      import { useCallback as memoize } from 'react';
      function save() {}
      export function useSettings(persist: () => void) {
        const commit = memoize(() => {
          save();
          persist();
        }, [persist]);
        const run = () => commit();
        run();
      }
    `);
    const memo = 'function:src/memo.ts#useSettings/callback:useCallback:commit';
    const save = 'function:src/memo.ts#save';
    expect(result.nodes).toContainEqual(
      expect.objectContaining({ id: memo, kind: 'function', symbol: 'commit' }),
    );
    expect(result.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'function:src/memo.ts#useSettings/run',
          to: memo,
          kind: 'calls',
        }),
        expect.objectContaining({ from: memo, to: save, kind: 'calls' }),
        expect.objectContaining({
          from: 'module:src/memo.ts',
          to: save,
          kind: 'calls',
        }),
        expect.objectContaining({
          from: memo,
          to: 'module:src/memo.ts',
          kind: 'unresolved',
        }),
      ]),
    );
    expect(
      result.diagnostics.map(({ code, source }) => [code, source?.line]),
    ).toEqual([['UNRESOLVED_CALL', 7]]);
  });

  it.each([
    [
      '型専用のimport',
      "import type { useCallback } from 'react';",
      'const run = useCallback(() => save(), []);',
    ],
    [
      '同名のlocal helper',
      'function useCallback(fn, deps) { return supplied; }',
      'const run = useCallback(() => save(), []);',
    ],
    [
      'mutableな結果',
      "import { useCallback } from 'react';",
      'let run = useCallback(() => save(), []); run = supplied;',
    ],
    [
      '未確定callback',
      "import { useCallback } from 'react';",
      'const run = useCallback(supplied, []);',
    ],
    [
      '選択されるcallback',
      "import { useCallback } from 'react';",
      'const run = useCallback(value ? (() => save()) : supplied, []);',
    ],
    [
      'オブジェクト経由',
      "import { useCallback } from 'react';",
      'const callbacks = { run: useCallback(() => save(), []) }; const run = callbacks.run;',
    ],
    [
      '同名をshadowする引数',
      "import { useCallback as memo } from 'react';",
      'const useCallback = supplied; const run = useCallback(() => save(), []);',
    ],
  ])('%sでは呼び出し先を確定しない', (_name, imports, binding) => {
    const result = inspect(`
      ${imports}
      function save() {}
      declare const supplied: () => void;
      declare const value: boolean;
      export function useSettings() {
        ${binding}
        run();
      }
    `);
    expect(result.nodes.some(({ id }) => id.includes(':useCallback:'))).toBe(
      false,
    );
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: 'UNRESOLVED_CALL',
        source: expect.objectContaining({ line: 8 }),
      }),
    );
  });
});
