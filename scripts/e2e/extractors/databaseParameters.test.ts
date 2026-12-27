import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractDependencies } from './dependencies';

const extract = (code: string, files: Record<string, string> = {}) => {
  const source = createSourceFixture({
    'src/data.ts': `
      import { createClient, SupabaseClient } from '@supabase/supabase-js';
      ${code}
    `,
    'node_modules/@supabase/auth-js/index.d.ts': `
      export default class GoTrueClient {
        getUser(): Promise<{ data: { user: { id: string } | null } }>;
      }
    `,
    'node_modules/@types/react/index.d.ts': `
      export declare function cache<T extends Function>(fn: T): T;
    `,
    'node_modules/@supabase/supabase-js/index.d.ts': `
      import { PostgrestQueryBuilder } from '@supabase/postgrest-js';
      import GoTrueClient from '@supabase/auth-js';
      export declare class SupabaseClient {
        constructor(url: string, key: string);
        auth: GoTrueClient;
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
        contains(column: string, value: string[]): PostgrestFilterBuilder;
        range(from: number, to: number): PostgrestFilterBuilder;
        order(column: string): PostgrestFilterBuilder;
      }
    `,
    ...files,
  });
  return extractDependencies(source, createSourceIndex(source));
};

const UNKNOWN_CLIENT =
  'Supabase型の呼出ですがclientの実装由来を確定できません。';
const unknownClients = (result: ReturnType<typeof extract>) =>
  result.diagnostics.filter(({ message }) => message === UNKNOWN_CLIENT);
const usesTable = (from: string, table: string) =>
  expect.objectContaining({ from, to: `table:${table}`, kind: 'uses' });

describe('閉じた関数へ渡されるDBクライアント', () => {
  it('同じmodule内の複数の実クライアントを同じtableへ結び付ける', () => {
    const result = extract(`
      const load = (client: SupabaseClient) =>
        client.from('session_rows').select('id').eq('name', 'test').contains('tags', ['a']).range(0, 10);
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

describe('認証のメソッドも使うDBクライアント', () => {
  const source = (use: string) => `
    const load = (client: SupabaseClient) => client.from('session_rows').select('id');
    export const run = async () => {
      const supabase = createClient('', '');
      ${use}
      return load(supabase);
    };
  `;

  it('auth-jsのメソッドを呼ぶだけのclientを渡す呼び出し元なら解決する', () => {
    const result = extract(source('await supabase.auth.getUser();'));
    expect(unknownClients(result)).toEqual([]);
    expect(result.edges).toContainEqual(
      usesTable('function:src/data.ts#load', 'session_rows'),
    );
  });

  it('authを変数へ取り出すと未解決に残す', () => {
    const result = extract(
      source('const auth = supabase.auth; await auth.getUser();'),
    );
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('clientから?.でauthを読むと未解決に残す', () => {
    const result = extract(source('await supabase?.auth.getUser();'));
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('auth-jsのGoTrueClientでない同名のgetUserは未解決に残す', () => {
    const result = extract(source('await supabase.auth.getUser();'), {
      'node_modules/@supabase/auth-js/index.d.ts': `
        export default class GoTrueClient {}
        export declare class OwnAuth {
          getUser(): Promise<{ data: { user: { id: string } | null } }>;
        }
      `,
      'node_modules/@supabase/supabase-js/index.d.ts': `
        import { PostgrestQueryBuilder } from '@supabase/postgrest-js';
        import { OwnAuth } from '@supabase/auth-js';
        export declare class SupabaseClient {
          constructor(url: string, key: string);
          auth: OwnAuth;
          from(table: string): PostgrestQueryBuilder;
          schema(name: string): SupabaseClient;
        }
        export declare function createClient(url: string, key: string): SupabaseClient;
      `,
    });
    expect(unknownClients(result)).toHaveLength(1);
  });
});

describe('exportした関数へ別のファイルから渡すDBクライアント', () => {
  const helper = {
    'src/helper.ts': `
      import type { SupabaseClient } from '@supabase/supabase-js';
      export const load = (client: SupabaseClient) =>
        client.from('session_rows').select('id');
    `,
  };
  const caller = (body: string) => `
    import { load } from './helper';
    declare function log(value: unknown): void;
    export const run = () => {
      ${body}
    };
  `;

  it('別のファイルの全呼び出し元が実クライアントを渡すなら解決する', () => {
    const result = extract(
      caller("const supabase = createClient('', ''); return load(supabase);"),
      helper,
    );
    expect(unknownClients(result)).toEqual([]);
    expect(result.edges).toContainEqual(
      usesTable('function:src/helper.ts#load', 'session_rows'),
    );
  });

  it('呼び出し元がclientを未知の関数へ渡すなら未解決に残す', () => {
    const result = extract(
      caller(
        "const supabase = createClient('', ''); log(supabase); return load(supabase);",
      ),
      helper,
    );
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('別のschemaのclientを渡す呼び出し元があれば未解決に残す', () => {
    const result = extract(
      caller("return load(createClient('', '').schema('private'));"),
      helper,
    );
    expect(unknownClients(result)).toHaveLength(1);
  });
});

describe('reactのcacheで包んだ関数が返すDBクライアント', () => {
  const auth = (body = '') => ({
    'lib.d.ts': `/// <reference no-default-lib="true"/>
      interface Array<T> { length: number; [index: number]: T }
      interface Boolean {}
      interface Function {}
      interface CallableFunction extends Function {}
      interface NewableFunction extends Function {}
      interface IArguments {}
      interface Number {}
      interface Object {}
      interface RegExp {}
      interface String {}
      interface Promise<T> { then<R>(onfulfilled: (value: T) => R): Promise<R> }
    `,
    'src/auth.ts': `
      import { cache } from 'react';
      import { createClient } from '@supabase/supabase-js';
      declare const flag: boolean;
      export const getAuth = cache(async () => {
        ${body || "const supabase = createClient('', '');"}
        const {
          data: { user },
        } = await supabase.auth.getUser();
        ${body.includes('return') ? '' : 'return { supabase, user };'}
      });
    `,
  });
  const reader = `
    import { getAuth } from './auth';
    export const run = async () => {
      const { supabase, user } = await getAuth();
      return supabase.from('session_rows').select('id').eq('id', user?.id ?? '');
    };
  `;
  const other = (body: string) => ({
    'src/other.ts': `
      import { getAuth } from './auth';
      declare function log(value: unknown): void;
      export const other = async () => {
        ${body}
      };
    `,
  });

  it('全ての受け手が読むだけなら、分割代入したclientのfromを解決する', () => {
    const result = extract(reader, {
      ...auth(),
      ...other(
        'const { supabase } = await getAuth(); await supabase.auth.getUser();',
      ),
    });
    expect(unknownClients(result)).toEqual([]);
    expect(result.edges).toContainEqual(
      usesTable('function:src/data.ts#run', 'session_rows'),
    );
  });

  it('別の受け手がclientを未知の関数へ渡すなら未解決に残す', () => {
    const result = extract(reader, {
      ...auth(),
      ...other('const { supabase } = await getAuth(); log(supabase);'),
    });
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('分割代入せずに受ける呼び出し元があれば未解決に残す', () => {
    const result = extract(reader, {
      ...auth(),
      ...other('const result = await getAuth(); log(result);'),
    });
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('returnが2つある関数なら未解決に残す', () => {
    const result = extract(reader, {
      ...auth(`
        const supabase = createClient('', '');
        if (flag) return { supabase, user: null };
        const {
          data: { user },
        } = await supabase.auth.getUser();
        return { supabase, user };
      `),
    });
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('cacheで包まないfunction宣言が返すclientは未解決に残し、例外を出さない', () => {
    const result = extract(
      `
        import { make } from './auth';
        export const run = () => {
          const { supabase } = make();
          return supabase.from('session_rows').select('id');
        };
      `,
      {
        'src/auth.ts': `
          import { createClient } from '@supabase/supabase-js';
          export function make() {
            const supabase = createClient('', '');
            return { supabase };
          }
        `,
      },
    );
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('受け手がletで分割代入するなら未解決に残す', () => {
    const result = extract(reader, {
      ...auth(),
      ...other(
        'let { supabase } = await getAuth(); await supabase.auth.getUser();',
      ),
    });
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('受け手がrestで残りを受けるなら未解決に残す', () => {
    const result = extract(reader, {
      ...auth(),
      ...other('const { user, ...rest } = await getAuth(); log(rest);'),
    });
    expect(unknownClients(result)).toHaveLength(1);
  });

  it('letで受けたclientを返すなら未解決に残す', () => {
    const result = extract(reader, {
      ...auth("let supabase = createClient('', '');"),
    });
    expect(unknownClients(result)).toHaveLength(1);
  });
});
