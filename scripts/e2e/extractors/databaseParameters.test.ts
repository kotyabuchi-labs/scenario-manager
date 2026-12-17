import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractDependencies } from './dependencies';

const extract = (code: string) => {
  const source = createSourceFixture({
    'src/data.ts': `
      import { createClient, SupabaseClient } from '@supabase/supabase-js';
      ${code}
    `,
    'node_modules/@supabase/supabase-js/index.d.ts': `
      import { PostgrestQueryBuilder } from '@supabase/postgrest-js';
      export declare class SupabaseClient {
        constructor(url: string, key: string);
        from(table: string): PostgrestQueryBuilder;
        schema(name: string): SupabaseClient;
      }
      export declare function createClient(url: string, key: string): SupabaseClient;
    `,
    'node_modules/@supabase/ssr/index.d.ts': `
      import type { SupabaseClient } from '@supabase/supabase-js';
      export declare function createBrowserClient(url: string, key: string): SupabaseClient;
      export declare function createServerClient(url: string, key: string): SupabaseClient;
    `,
    'node_modules/@supabase/postgrest-js/index.d.ts': `
      export declare class PostgrestQueryBuilder {
        select(columns: string): PostgrestFilterBuilder;
      }
      export declare class PostgrestFilterBuilder {
        eq(column: string, value: string): PostgrestFilterBuilder;
        range(from: number, to: number): PostgrestFilterBuilder;
        order(column: string): PostgrestFilterBuilder;
      }
    `,
  });
  return extractDependencies(source, createSourceIndex(source));
};

describe('閉じた関数へ渡されるDBクライアント', () => {
  it('同じmodule内の複数の実クライアントを同じtableへ結び付ける', () => {
    const result = extract(`
      const load = (client: SupabaseClient) =>
        client.from('session_rows').select('id').eq('name', 'test').range(0, 10);
      const wrap = (client: SupabaseClient) => load(client);
      export const direct = () => load(createClient('', ''));
      export const throughHelper = () => {
        const actual = createClient('', '');
        return wrap(actual);
      };
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.edges).toContainEqual(
      expect.objectContaining({
        from: 'function:src/data.ts#load',
        to: 'table:session_rows',
        kind: 'uses',
      }),
    );
    expect(result.edges).toContainEqual(
      expect.objectContaining({
        from: 'function:src/data.ts#throughHelper',
        to: 'function:src/data.ts#wrap',
        kind: 'calls',
      }),
    );
  });

  it.each([
    [
      '見えない呼び出し',
      'export { load }; export const run = () => load(createClient("", ""));',
    ],
    [
      '値の持ち出し',
      'declare function later(callback: unknown): void; later(load); export const run = () => load(createClient("", ""));',
    ],
    [
      '別schemaの実引数',
      'export const run = () => load(createClient("", "").schema("private"));',
    ],
    [
      '同名の独自型',
      'declare const fake: SupabaseClient; export const run = () => load(fake);',
    ],
    [
      '不明な実引数も混在',
      'declare const fake: SupabaseClient; export const run = () => [load(createClient("", "")), load(fake)];',
    ],
    [
      '実引数を書き換える',
      'export const run = () => { const client = createClient("", ""); client.from = other; return load(client); };',
    ],
    [
      '実引数を外部へ渡す',
      'declare function escape(value: unknown): void; export const run = () => { const client = createClient("", ""); escape({client}); return load(client); };',
    ],
  ])('%sではtableを推測しない', (_kind, callers) => {
    const result = extract(`
      const load = (client: SupabaseClient) =>
        client.from('session_rows').select('id').range(0, 10);
      ${callers}
    `);
    expect(result.nodes.some((node) => node.id === 'table:session_rows')).toBe(
      false,
    );
    expect(
      result.diagnostics.filter(
        (item) =>
          item.code === 'UNRESOLVED_CALL' &&
          item.anchor?.ownerId === 'function:src/data.ts#load',
      ),
    ).toHaveLength(1);
  });

  it('動的tableや別schemaの診断を連鎖でも保持する', () => {
    const result = extract(`
      export const byName = (name: string) =>
        createClient('', '').from(name).select('id').range(0, 10);
      export const privateRows = () =>
        createClient('', '').schema('private').from('session_rows').select('id');
    `);
    expect(result.diagnostics.map((diag) => diag.code)).toEqual(
      expect.arrayContaining(['UNRESOLVED_DB_TARGET', 'UNRESOLVED_DB_SCHEMA']),
    );
    expect(result.nodes.some((node) => node.id === 'table:session_rows')).toBe(
      false,
    );
  });
});

describe('同じtableに対する可変クエリ', () => {
  it('ifとswitchの各辺で初期化済みの同じクエリを保つ', () => {
    const result = extract(`
      export const load = async (selected: string) => {
        const client = createClient('', '');
        let query = client.from('session_rows').select('id');
        if (selected) query = query.eq('name', selected);
        switch (selected) {
          case 'new':
            query = query.order('created_at').order('id');
            break;
          default:
            query = query.order('id');
        }
        query = query.range(0, 10);
        return await query;
      };
    `);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges.filter((edge) => edge.to === 'table:session_rows'),
    ).toEqual([
      expect.objectContaining({
        kind: 'uses',
        from: 'function:src/data.ts#load',
      }),
    ]);
  });

  it('非公開関数に注入された同じクライアントでも追跡する', () => {
    const result = extract(`
      const prepare = (client: SupabaseClient, enable: boolean) => {
        let query = client.from('session_rows').select('id');
        if (enable) query = query.eq('name', 'sample');
        return query.order('id');
      };
      export const load = () => prepare(createClient('', ''), true).range(0, 10);
    `);
    expect(result.diagnostics).toEqual([]);
    expect(result.edges).toContainEqual(
      expect.objectContaining({
        from: 'function:src/data.ts#prepare',
        to: 'table:session_rows',
        kind: 'uses',
      }),
    );
  });

  it('別tableのbuilderを再代入しても両方のtable辺を残す', () => {
    const result = extract(`
      export const load = (flag: boolean) => {
        const client = createClient('', '');
        let query = client.from('session_rows').select('id');
        if (flag) query = client.from('different').select('id');
        return query.range(0, 10);
      };
    `);
    expect(result.diagnostics).toEqual([]);
    expect(
      result.edges
        .filter(({ kind, to }) => kind === 'uses' && to.startsWith('table:'))
        .map(({ to }) => to)
        .sort(),
    ).toEqual(['table:different', 'table:session_rows']);
  });

  it.each([
    ['クエリを外部に渡す', 'opaque(query);'],
    ['チェーンの結果を別変数として保持', "const alias = query.order('id');"],
    ['外部へ渡すクロージャで変更', "opaque(() => query.order('id'));"],
    ['未知の代入', 'query = unsafe;'],
    ['更新演算子', 'query ||= unsafe;'],
    ['メソッドの書き換え', 'query.order = unsafe;'],
    ['未知チェーンへ持ち出し', "opaque(query.order('id'));"],
  ])('%sがあれば、後続の作用先を推測しない', (_description, statement) => {
    const result = extract(`
      declare function opaque(candidate: unknown): void;
      declare const unsafe: any;
      export const load = async (flag: boolean) => {
        const client = createClient('', '');
        let query = client.from('session_rows').select('id');
        if (flag) { ${statement} }
        return await query.range(0, 10);
      };
    `);
    expect(
      result.diagnostics.some(
        (issue) =>
          issue.code === 'UNRESOLVED_CALL' && issue.source?.line === 10,
      ),
    ).toBe(true);
  });

  it('ブラウザー用の共有クライアントでもbuilderの出所を認定する', () => {
    const result = extract(`
      import { createBrowserClient, createServerClient } from '@supabase/ssr';
      const singleton = () => createBrowserClient('', '');
      const injected = (client: SupabaseClient) => {
        let query = client.from('session_rows').select('id');
        return query.range(0, 10);
      };
      export const browser = () => {
        const client = singleton();
        let query = client.from('session_rows').select('id');
        return query.range(0, 10);
      };
      export const direct = () => {
        let query = createBrowserClient('', '').from('session_rows').select('id');
        return query.range(0, 10);
      };
      export const relay = () => injected(singleton());
      export const server = () => {
        let query = createServerClient('', '').from('session_rows').select('id');
        return query.range(0, 10);
      };
      export const construct = () => {
        let query = new SupabaseClient('', '').from('session_rows').select('id');
        return query.range(0, 10);
      };
    `);
    expect(
      result.diagnostics
        .filter(({ code }) => code === 'UNRESOLVED_CALL')
        .map(({ anchor }) => anchor?.ownerId),
    ).toEqual([]);
    expect(
      result.edges.filter(
        ({ to, kind }) => to === 'table:session_rows' && kind === 'uses',
      ),
    ).toHaveLength(5);
  });

  it('SDK宣言のfromは認定し、初期化前のbuilder参照は認定しない', () => {
    const result = extract(`
      declare const alternate: SupabaseClient['from'];
      export const mutated = () => {
        const client = createClient('', '');
        client.from = alternate;
        let query = client.from('session_rows').select('id');
        return query.range(0, 10);
      };
      export const beforeInit = async () => {
        await query.range(0, 10);
        let query = createClient('', '').from('session_rows').select('id');
        return await query;
      };
    `);
    expect(
      result.diagnostics
        .filter(({ code }) => code === 'UNRESOLVED_CALL')
        .map(({ anchor }) => anchor?.ownerId),
    ).toEqual(['function:src/data.ts#beforeInit']);
  });
});
