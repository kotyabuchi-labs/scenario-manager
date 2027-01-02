import { describe, expect, it } from 'vitest';

import cases from '../fixtures/routes/cases.json';
import { inventoryNodeSchema } from '../inventorySchema';
import { extractRoutes } from './routes';

describe('extractRoutes', () => {
  it.each(cases.valid)('$fileをURL・slot・navigationへ分離する', (fixture) => {
    const result = extractRoutes([fixture.file]);
    expect(result.diagnostics).toEqual([]);
    expect(result.nodes).toEqual([
      {
        id: `${fixture.kind}:${fixture.file}`,
        kind: fixture.kind,
        source: { file: fixture.file, line: 1, column: 1 },
        url: fixture.url,
        slots: fixture.slots,
        navigation: fixture.navigation,
      },
    ]);
    expect(inventoryNodeSchema.safeParse(result.nodes[0]).success).toBe(true);
  });

  it.each(
    cases.invalid,
  )('$fileの解釈不能を診断しURLを確定しない', (fixture) => {
    const result = extractRoutes([fixture.file]);
    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0]).not.toHaveProperty('url');
    expect(result.diagnostics).toContainEqual({
      code: fixture.code,
      message: expect.any(String),
      severity: 'error',
      source: { file: fixture.file, line: 1, column: 1 },
    });
  });

  it('private folder・metadata・通常モジュールを入口にしない', () => {
    expect(extractRoutes(cases.ignored)).toEqual({
      nodes: [],
      diagnostics: [],
    });
  });

  it('移した画面の入口を、移す前のファイル名のIDで見つける', () => {
    const file = 'src/app/(main)/scenarios/(browse)/[id]/page.spa.tsx';
    const { nodes, diagnostics } = extractRoutes([file]);
    expect(diagnostics).toEqual([]);
    expect(nodes).toEqual([
      expect.objectContaining({
        id: 'page:src/app/(main)/scenarios/(browse)/[id]/page.tsx',
        kind: 'page',
        source: { file, line: 1, column: 1 },
        url: '/scenarios/[id]',
      }),
    ]);
  });

  it('Next.js の側で Hono の API を受ける口は、API の入口に数えない', () => {
    const { nodes } = extractRoutes([
      'src/app/api/[...path]/route.ts',
      'src/app/api/other/[...path]/route.ts',
    ]);
    expect(nodes.map(({ id }) => id)).toEqual([
      'route:src/app/api/other/[...path]/route.ts',
    ]);
  });

  it('移す前の画面が残っていれば失敗にする', () => {
    const { nodes, diagnostics } = extractRoutes([
      'src/app/terms/page.tsx',
      'src/app/terms/page.spa.tsx',
    ]);
    expect(nodes.map(({ source }) => source.file)).toEqual([
      'src/app/terms/page.tsx',
    ]);
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: 'route.duplicate-screen',
        severity: 'error',
      }),
    ]);
  });

  describe('移す途中の layout・loading・error', () => {
    const codes = (files: string[]) =>
      extractRoutes(files).diagnostics.map(({ code }) => code);
    const error = 'src/app/sessions/error.tsx';
    const movedError = 'src/app/sessions/error.spa.tsx';
    const page = 'src/app/sessions/new/page.tsx';
    const movedPage = 'src/app/sessions/page.spa.tsx';

    it('新旧の画面が下にある間は両方を置き、Next.jsの側だけを入口にする', () => {
      const { nodes, diagnostics } = extractRoutes([
        error,
        movedError,
        page,
        movedPage,
      ]);
      expect(diagnostics).toEqual([]);
      expect(nodes.map(({ source }) => source.file)).toEqual([
        error,
        page,
        movedPage,
      ]);
    });

    it('使う画面が残っているのに片方が無ければ失敗にする', () => {
      expect(codes([error, page, movedPage])).toEqual(['route.missing-shell']);
      expect(codes([movedError, page, movedPage])).toEqual([
        'route.missing-shell',
      ]);
    });

    it('使う画面がもう無いのに残っていれば失敗にする', () => {
      expect(codes([error, movedError, movedPage])).toEqual([
        'route.unused-shell',
      ]);
      expect(codes([movedError, movedPage])).toEqual([]);
    });
  });

  it('dotを含むgroupとcatch-allの後のgroupはURL segmentとして数えない', () => {
    const { nodes, diagnostics } = extractRoutes([
      'src/app/(.archive)/docs/[...slug]/(group)/page.tsx',
    ]);
    expect(diagnostics).toEqual([]);
    expect(nodes[0]?.url).toBe('/docs/[...slug]');
  });

  it('同じURLのstandaloneとinterceptedを別IDで保持する', () => {
    const files = [
      'src/app/(main)/scenarios/[id]/page.tsx',
      'src/app/(main)/scenarios/@detail/(.)[id]/page.tsx',
    ];
    const { nodes } = extractRoutes(files);
    expect(nodes).toHaveLength(2);
    expect(new Set(nodes.map(({ id }) => id)).size).toBe(2);
    expect(nodes.map(({ url }) => url)).toEqual([
      '/scenarios/[id]',
      '/scenarios/[id]',
    ]);
    expect(nodes.map(({ navigation }) => navigation).sort()).toEqual([
      'direct',
      'intercepted',
    ]);
  });

  it('入力順序・重複に依存せずbyte一致し、入力一覧を変更しない', () => {
    const files = [...cases.valid, ...cases.invalid].map(({ file }) => file);
    const original = [...files];
    const first = extractRoutes(files);
    const second = extractRoutes([...files, ...files].reverse());
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(files).toEqual(original);
    expect(
      first.nodes.map(
        ({ id, kind, source }) => id === `${kind}:${source.file}`,
      ),
    ).not.toContain(false);
  });
});
