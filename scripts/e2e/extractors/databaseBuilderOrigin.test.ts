import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { createDatabaseResolver } from './database';
import { extractDependencies } from './dependencies';
import { createDependencyProvenance } from './dependencyProvenance';
import { createFactoryReturnMember } from './factoryReturnMember';
import { createReactCacheReader } from './reactCache';

const setup = (code: string) => {
  const context = createSourceFixture({
    'src/data.ts': `
      import { createClient, SupabaseClient } from '@supabase/supabase-js';
      import type { PostgrestFilterBuilder } from '@supabase/postgrest-js';
      ${code}
    `,
    'node_modules/@supabase/supabase-js/index.d.ts': `
      import { PostgrestQueryBuilder, PostgrestFilterBuilder } from '@supabase/postgrest-js';
      export declare class SupabaseClient {
        from(table: string): PostgrestQueryBuilder;
        rpc(name: string): PostgrestFilterBuilder;
      }
      export declare function createClient(url: string, key: string): SupabaseClient;
    `,
    'node_modules/@supabase/postgrest-js/index.d.ts': `
      export declare class PostgrestQueryBuilder {
        select(): PostgrestFilterBuilder;
        update(value: object): PostgrestFilterBuilder;
        insert(value: object): PostgrestFilterBuilder;
        upsert(value: object): PostgrestFilterBuilder;
        delete(): PostgrestFilterBuilder;
      }
      export declare class PostgrestFilterBuilder {
        eq(column: string, value: string): PostgrestFilterBuilder;
        range(from: number, to: number): PostgrestFilterBuilder;
      }
    `,
    'lib.d.ts': `/// <reference no-default-lib="true"/>
      interface Array<T> { length: number; [index: number]: T }
      interface PromiseConstructor { all(values: unknown): unknown }
      declare var Promise: PromiseConstructor;
    `,
  });
  const index = createSourceIndex(context);
  const database = createDatabaseResolver(
    context,
    index,
    createDependencyProvenance(context, index),
    {
      factoryReturns: createFactoryReturnMember(context, index),
      reactCache: createReactCacheReader(context, index),
    },
  );
  const findCall = (target: string) => {
    const visit = (node: ts.Node): ts.CallExpression | undefined => {
      if (ts.isCallExpression(node) && node.getText() === target) return node;
      return ts.forEachChild(node, visit);
    };
    const file = context.files.find(({ path }) => path === 'src/data.ts');
    const call = isNil(file) ? undefined : visit(file.sourceFile);
    if (isNil(call)) throw new Error(`呼び出しが見つかりません: ${target}`);
    return call;
  };
  return {
    known: (target: string) => database.isKnownQueryBuilder(findCall(target)),
    extract: () => extractDependencies(context, index),
    callLocation: (target: string) => index.location(findCall(target)),
  };
};

describe('SDKのクエリビルダーの出所', () => {
  it.each([
    ['from', "client.from('t').select().eq('id', '1')"],
    ['rpc', "client.rpc('find').eq('id', '1')"],
    ['update', "client.from('t').update({}).eq('id', '1')"],
    ['insert', "client.from('t').insert({}).eq('id', '1')"],
    ['upsert', "client.from('t').upsert({}).eq('id', '1')"],
    ['delete', "client.from('t').delete().eq('id', '1')"],
  ])('client不明でも%s由来の鎖を認定する', (_name, target) => {
    const fixture = setup(`
      export const load = (client: SupabaseClient) => ${target};
    `);
    expect(fixture.known(target)).toBe(true);
    expect(fixture.extract().diagnostics).toEqual([
      expect.objectContaining({
        code: 'UNRESOLVED_CALL',
        message: 'Supabase型の呼出ですがclientの実装由来を確定できません。',
      }),
    ]);
  });

  it('根の診断のanchorを保持する', () => {
    const root = setup(`
      export const load = (client: SupabaseClient) => client.from('t');
    `).extract();
    const chain = setup(`
      export const load = (client: SupabaseClient) => client.from('t').select().eq('id', '1');
    `).extract();
    expect(root.diagnostics).toHaveLength(1);
    expect(chain.diagnostics.map(({ anchor }) => anchor)).toEqual(
      root.diagnostics.map(({ anchor }) => anchor),
    );
  });

  it('既知の根のtable辺だけを残す', () => {
    const result = setup(`
      export const load = () => createClient('', '').from('t').update({}).eq('id', '1');
    `).extract();
    expect(result.diagnostics).toEqual([]);
    expect(result.edges.filter(({ to }) => to.startsWith('table:'))).toEqual([
      expect.objectContaining({
        from: 'function:src/data.ts#load',
        to: 'table:t',
        kind: 'uses',
      }),
    ]);
  });

  it('constの初期化子と同じbuilder型のasを通る', () => {
    const fixture = setup(`
      export const load = (client: SupabaseClient) => {
        const query = client.from('t').select();
        return (query as PostgrestFilterBuilder).eq('id', '1');
      };
    `);
    expect(
      fixture.known("(query as PostgrestFilterBuilder).eq('id', '1')"),
    ).toBe(true);
  });

  it('module直下のletも同じスコープの代入を確認する', () => {
    const fixture = setup(`
      declare const client: SupabaseClient;
      let q = client.from('t').select();
      q = q.eq('id', '1');
      q.range(0, 10);
    `);
    expect(fixture.known("q.eq('id', '1')")).toBe(true);
    expect(fixture.known('q.range(0, 10)')).toBe(true);
  });

  it.each([
    'return q;',
    'return await q;',
    'return Promise.all([q]);',
  ])('自己代入したletを安全に利用する (%s)', (use) => {
    const fixture = setup(`
      export const load = async (client: SupabaseClient) => {
        let q = client.from('t').select();
        q = q.eq('id', '1');
        ${use}
      };
    `);
    expect(fixture.known("q.eq('id', '1')")).toBe(true);
    expect(fixture.extract().diagnostics).toEqual([
      expect.objectContaining({
        message: 'Supabase型の呼出ですがclientの実装由来を確定できません。',
      }),
    ]);
  });

  it('すべてのreturnを確認してローカル関数の戻り値を認定する', () => {
    const fixture = setup(`
      export const load = (client: SupabaseClient, flag: boolean) => {
        const make = () => {
          let q = client.from('t').select();
          if (flag) q = q.eq('id', '1');
          function nested() { return null; }
          if (flag) return q;
          return q.eq('id', '2');
        };
        return make().range(0, 10);
      };
    `);
    expect(fixture.known('make().range(0, 10)')).toBe(true);
    expect(fixture.extract().diagnostics).toEqual([
      expect.objectContaining({
        message: 'Supabase型の呼出ですがclientの実装由来を確定できません。',
      }),
    ]);
  });

  it.each([
    [
      'SDK外の同名メソッド',
      `class Local {
        eq(column: string, value: string): PostgrestFilterBuilder { return opaque; }
        range(from: number, to: number): PostgrestFilterBuilder { return opaque; }
      }
      const q: Local = client.from('t').select();`,
    ],
    [
      '出所不明の代入',
      `let q = client.from('t').select();
      q = opaque;`,
    ],
    [
      '別の関数からの代入',
      `let q = client.from('t').select();
      const replace = () => { q = client.from('t').select(); };`,
    ],
    [
      '分割代入',
      `let q = client.from('t').select();
      ({ q } = { q: client.from('t').select() });`,
    ],
    [
      'インクリメント',
      `let q = client.from('t').select();
      q++;`,
    ],
    [
      'anyを経たキャスト',
      `const q = (client.from('t').select() as any) as PostgrestFilterBuilder;`,
    ],
    [
      'unknownを経たキャスト',
      `const q = (client.from('t').select() as unknown) as PostgrestFilterBuilder;`,
    ],
    [
      '片方のreturnの出所が不明',
      `const make = () => {
        if (flag) return client.from('t').select();
        return opaque;
      };
      const q = make();`,
    ],
    [
      '再代入された関数宣言',
      `function make() { return client.from('t').select(); }
      make = () => client.from('t').select();
      const q = make();`,
    ],
    [
      '標準libでないPromise.all',
      `let q = client.from('t').select();
      const Promise = { all(values: unknown) { return values; } };
      Promise.all([q]);`,
    ],
  ])('%sは鎖の証明を拒否する', (_name, declaration) => {
    const fixture = setup(`
      export const load = (
        client: SupabaseClient,
        opaque: PostgrestFilterBuilder,
        flag: boolean,
      ) => {
        ${declaration}
        return q.eq('id', '1');
      };
    `);
    const target = "q.eq('id', '1')";
    expect(fixture.known(target)).toBe(false);
    expect(fixture.extract().diagnostics).toContainEqual(
      expect.objectContaining({
        code: 'UNRESOLVED_CALL',
        source: fixture.callLocation(target),
      }),
    );
  });

  it.each([
    ["client.from('t').select()?.eq('id', '1')"],
    ["client.from('t').select().eq(...args)"],
  ])('optional chain・spreadの呼び出しを拒否する (%s)', (target) => {
    const fixture = setup(`
      export const load = (client: SupabaseClient, args: [string, string]) => ${target};
    `);
    expect(fixture.known(target)).toBe(false);
  });

  it('関数の探索は深さ4までとし、循環を止める', () => {
    const fixture = setup(`
      export const load = (client: SupabaseClient) => {
        const first = () => client.from('t').select();
        const second = () => first();
        const third = () => second();
        const fourth = () => third();
        const fifth = () => fourth();
        function cycle(): PostgrestFilterBuilder { return cycle(); }
        fourth().range(0, 10);
        fifth().range(0, 10);
        cycle().range(0, 10);
      };
    `);
    expect(fixture.known('fourth().range(0, 10)')).toBe(true);
    expect(fixture.known('fifth().range(0, 10)')).toBe(false);
    expect(fixture.known('cycle().range(0, 10)')).toBe(false);
  });
});
