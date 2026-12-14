import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractDependencies } from './dependencies';

const inspect = (source: string) => {
  const context = createSourceFixture({
    'src/effects.ts': source,
    'node_modules/@types/react/index.d.ts':
      'export function useEffect(effect: () => void | (() => void), dependencies: readonly unknown[]): void;',
  });
  return extractDependencies(context, createSourceIndex(context));
};

describe('React Effectに閉じた局所関数の呼び出し', () => {
  it('Effect自身の実行を追加せず、直接呼ぶ局所関数とその依存だけを結ぶ', () => {
    const result = inspect(`
      import { useEffect as effect } from 'react';
      function release() {}
      declare const register: (fn: () => void) => void;
      declare const unknown: () => void;
      export function useExample() {
        effect(() => {
          const cleanup = () => { release(); unknown(); };
          const run = () => {
            cleanup();
          };
          run();
          register(() => cleanup());
          return cleanup;
        }, []);
      }
    `);
    const effect = 'function:src/effects.ts#useExample/callback:useEffect';
    const calls = result.edges.filter(({ kind }) => kind === 'calls');
    expect(calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ from: effect, to: `${effect}/run` }),
        expect.objectContaining({
          from: `${effect}/run`,
          to: `${effect}/cleanup`,
        }),
        expect.objectContaining({
          from: `${effect}/cleanup`,
          to: 'function:src/effects.ts#release',
        }),
        expect.objectContaining({
          from: 'module:src/effects.ts',
          to: 'function:src/effects.ts#release',
        }),
      ]),
    );
    expect(calls.some(({ to }) => to === effect)).toBe(false);
    expect(calls.filter(({ to }) => to === `${effect}/cleanup`)).toHaveLength(
      1,
    );
    expect(
      result.diagnostics
        .filter(({ code }) => code === 'UNRESOLVED_CALL')
        .map(({ source }) => source?.line)
        .sort(),
    ).toEqual([13, 8, 13].sort());
  });

  it.each([
    [
      '型専用のimport',
      "import type { useEffect } from 'react';",
      'useEffect(() => { const run = () => release(); run(); }, []);',
    ],
    [
      '同名のローカル関数',
      'function useEffect(fn, deps) {}',
      'useEffect(() => { const run = () => release(); run(); }, []);',
    ],
    [
      '可変の結果',
      "import { useEffect } from 'react';",
      'useEffect(() => { let run = () => release(); run = unknown; run(); }, []);',
    ],
    [
      '複数のEffect',
      "import { useEffect } from 'react';",
      'useEffect(() => {}, []); useEffect(() => { const run = () => release(); run(); }, []);',
    ],
    [
      '引数のshadow',
      "import { useEffect } from 'react';",
      'useEffect(() => { const run = () => release(); register((run) => run()); }, []);',
    ],
    [
      '宣言より前の呼び出し',
      "import { useEffect } from 'react';",
      'useEffect(() => { run(); const run = () => release(); }, []);',
    ],
    [
      '別のコールバックでの実行',
      "import { useEffect } from 'react';",
      'useEffect(() => { const run = () => release(); register(() => run()); }, []);',
    ],
  ])('%sでは局所関数への呼び出しを確定しない', (_name, imports, body) => {
    const result = inspect(`
      ${imports}
      function release() {}
      declare const unknown: () => void;
      declare const register: (fn: () => void) => void;
      export function useExample() {
        ${body}
      }
    `);
    expect(
      result.nodes.some(({ id }) => id.includes('/callback:useEffect')),
    ).toBe(false);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'UNRESOLVED_CALL' }),
    );
  });
});
