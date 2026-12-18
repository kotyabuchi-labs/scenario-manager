import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractDependencies } from './dependencies';

const inspect = (source: string) => {
  const context = createSourceFixture({
    'src/effects.ts': source,
    'node_modules/@types/react/index.d.ts':
      'export function useEffect(effect: () => void | (() => void), dependencies: readonly unknown[]): void;\nexport function useCallback<T>(callback: T, dependencies: readonly unknown[]): T;',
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
    // register に渡した無名の関数からの呼び出しも、同じEffectの局所関数へ結ぶ。
    expect(
      calls
        .filter(({ to }) => to === `${effect}/cleanup`)
        .map(({ from, source }) => [from, source.line]),
    ).toEqual(
      expect.arrayContaining([
        [`${effect}/run`, 10],
        [effect, 13],
      ]),
    );
    expect(
      result.diagnostics
        .filter(({ code }) => code === 'UNRESOLVED_CALL')
        .map(({ source }) => source?.line)
        .sort(),
    ).toEqual([13, 8].sort());
  });

  it('useCallbackの本文の局所関数を、その本文と中の無名の関数から結ぶ', () => {
    const result = inspect(`
      import { useCallback } from 'react';
      function release() {}
      declare const later: (fn: () => void) => void;
      export function useExample() {
        const search = useCallback((immediate: boolean) => {
          const execute = () => release();
          if (immediate) execute();
          else later(() => execute());
        }, []);
        return search;
      }
    `);
    const memo =
      'function:src/effects.ts#useExample/callback:useCallback:search';
    expect(
      result.edges
        .filter(({ kind, to }) => kind === 'calls' && to === `${memo}/execute`)
        .map(({ from, source }) => [from, source.line]),
    ).toEqual([
      [memo, 8],
      [memo, 9],
    ]);
    expect(
      result.diagnostics
        .filter(({ code }) => code === 'UNRESOLVED_CALL')
        .map(({ source }) => source?.line),
    ).toEqual([9]);
  });

  it('複数のEffectでは順番で区別し、それぞれの局所関数を結ぶ', () => {
    const result = inspect(`
      import { useEffect } from 'react';
      function release() {}
      export function useExample() {
        useEffect(() => {
          const first = () => release();
          first();
        }, []);
        useEffect(() => {
          const second = () => release();
          second();
        }, []);
      }
    `);
    const owner = 'function:src/effects.ts#useExample';
    const calls = result.edges.filter(({ kind }) => kind === 'calls');
    expect(calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: `${owner}/callback:useEffect:1`,
          to: `${owner}/callback:useEffect:1/first`,
        }),
        expect.objectContaining({
          from: `${owner}/callback:useEffect:2`,
          to: `${owner}/callback:useEffect:2/second`,
        }),
      ]),
    );
    expect(
      result.diagnostics.filter(({ code }) => code === 'UNRESOLVED_CALL'),
    ).toEqual([]);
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
      '引数のshadow',
      "import { useEffect } from 'react';",
      'useEffect(() => { const run = () => release(); register((run) => run()); }, []);',
    ],
    [
      '宣言より前の呼び出し',
      "import { useEffect } from 'react';",
      'useEffect(() => { run(); const run = () => release(); }, []);',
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
