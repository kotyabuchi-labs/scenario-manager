import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import {
  createOmitIdentifier,
  diagnosticSyntaxHash,
} from '../diagnosticAnchors';
import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { extractDependencies } from './dependencies';

const extract = (body: string, files: Record<string, string> = {}) => {
  const source = createSourceFixture({
    'src/schema.ts': body,
    'src/effects.ts':
      'export function persist(value: string) { return value; }',
    'node_modules/zod/index.d.ts': "export * as z from './v4/classic/schemas';",
    'node_modules/zod/v4/classic/schemas.d.ts': `
      import type { $RefinementCtx } from '../core/api';
      export interface _ZodType {
        transform(callback: (value: string) => string): ZodType;
        refine(callback: (value: string, ctx: $RefinementCtx) => boolean): ZodType;
        superRefine(callback: (value: string, ctx: $RefinementCtx) => void): ZodType;
        pipe(other: ZodType): ZodType;
        or(other: ZodType): ZodType;
        url(): ZodType;
        unwrap(): ZodType;
        min(n: number): ZodType;
        optional(): ZodType;
        default(value: string): ZodType;
        clone(): ZodType;
        parse(input: unknown): string;
        safeParse(input: unknown): unknown;
      }
      export interface ZodType extends _ZodType {}
      export interface ZodObject<T> extends ZodType {
        shape: T;
        extend<U>(shape: U): ZodObject<T & U>;
        superRefine(callback: (value: string, ctx: $RefinementCtx) => void): ZodObject<T>;
      }
      export declare function string(): ZodType;
      export declare function object<T>(shape: T): ZodObject<T>;
      export declare function array(schema: ZodType): ZodType;
      export declare function union(schemas: [ZodType, ZodType]): ZodType;
    `,
    'node_modules/zod/v4/core/api.d.ts': `
      export interface $RefinementCtx { addIssue(issue: string): void; }
    `,
    ...files,
  });
  const index = createSourceIndex(source);
  return { ...extractDependencies(source, index), source, index };
};

const unresolvedAt = (data: ReturnType<typeof extract>) =>
  data.diagnostics
    .filter((issue) => issue.code === 'UNRESOLVED_CALL')
    .map((issue) => issue.anchor?.ownerId);

describe('Zodのスキーマ構築に続くメソッド', () => {
  it('名前付きcallbackの未解決診断と検証元からのcalls辺を保持する', () => {
    const data = extract(`
      import { z as validator } from 'zod';
      import { persist } from './effects';
      declare function opaque(value: string): unknown;
      const mapper = (value: string) => {
        persist(value);
        opaque(value);
        return value;
      };
      const schema = validator.string()
        .refine((value) => value !== '')
        .transform(mapper)
        .pipe(validator.string().min(1))
        .optional().default('');
      export const parseInput = (input: unknown) => schema.parse(input);
      export const validate = (input: unknown) => schema.safeParse(input);
    `);
    expect(unresolvedAt(data).sort()).toEqual([
      'function:src/schema.ts#mapper',
    ]);
    for (const name of ['parseInput', 'validate']) {
      expect(data.edges).toContainEqual(
        expect.objectContaining({
          from: `function:src/schema.ts#${name}`,
          to: 'function:src/schema.ts#mapper',
          kind: 'calls',
        }),
      );
    }
    expect(data.edges).toContainEqual(
      expect.objectContaining({
        from: 'function:src/schema.ts#mapper',
        to: 'function:src/effects.ts#persist',
        kind: 'calls',
      }),
    );
  });

  it('const・import別名・extendしたshapeとctxの実宣言をたどる', () => {
    const data = extract(
      `
        import { z } from 'zod';
        import { existing as base } from './base';
        const date = z.string().url();
        const schema = base.extend({
          date: date.optional().or(date).pipe(z.string()).optional(),
        }).superRefine((value, context) => {
          context.addIssue(value);
        });
        const refined = date.refine((value, context) => {
          context.addIssue(value);
          return true;
        });
        export const run = (input: unknown) => {
          schema.shape.message.unwrap();
          schema.shape.date.unwrap();
          refined.parse(input);
          schema.safeParse(input);
          schema.shape.date.safeParse(input);
        };
      `,
      {
        'src/base.ts': `
          import { z } from 'zod';
          export const existing = z.object({ message: z.string().optional() });
        `,
      },
    );
    expect(unresolvedAt(data)).toEqual([]);
  });

  it.each([
    [
      '自作クラス',
      'declare class Fake { safeParse(input: unknown): unknown; } const schema: Fake = z.string();',
    ],
    ['let', 'let schema = z.string().refine((value) => value !== "");'],
    [
      'プロパティへの代入',
      'const schema = z.string(); schema.optional = schema.optional;',
    ],
    [
      'プロパティのdelete',
      'const schema = z.string(); delete schema.optional;',
    ],
    [
      '未解決のcallback本文',
      'const schema = z.string().refine((value) => opaque(value));',
    ],
    [
      '入れ子の未解決callback',
      'const schema = z.object({ field: z.string().refine((value) => opaque(value)) });',
    ],
    [
      '書き換えられたcallback',
      'function callback(value: string) { return true; } const schema = z.string().refine(callback); callback = (value) => false;',
    ],
  ])('%sを含むschemaのsafeParseは未解決のままにする', (_kind, schema) => {
    const data = extract(`
      import { z } from 'zod';
      declare function opaque(value: string): boolean;
      ${schema}
      export const validate = (input: unknown) => schema.safeParse(input);
    `);
    expect(unresolvedAt(data)).toContain('function:src/schema.ts#validate');
  });

  it('別ファイルのimport別名によるプロパティの書き込みも拒否する', () => {
    const data = extract(
      `
        import { schema } from './shared';
        export const validate = (input: unknown) => schema.safeParse(input);
      `,
      {
        'src/shared.ts': `
          import { z } from 'zod';
          export const schema = z.string();
        `,
        'src/write.ts': `
          import { schema as alias } from './shared';
          alias.optional = alias.optional;
        `,
      },
    );
    expect(unresolvedAt(data)).toContain('function:src/schema.ts#validate');
  });

  it('自作のRefinementCtxのaddIssueは実際のrefine内でも未解決にする', () => {
    const data = extract(`
      import { z } from 'zod';
      interface RefinementCtx { addIssue(issue: string): void; }
      export const build = () => z.string().refine((value, context: RefinementCtx) => {
        context.addIssue(value);
        return true;
      });
    `);
    expect(unresolvedAt(data)).toEqual(['function:src/schema.ts#build']);
  });

  it('書き換えられたctxのaddIssueは未解決にする', () => {
    const data = extract(`
      import { z } from 'zod';
      import type { $RefinementCtx } from 'zod/v4/core/api';
      declare const replacement: $RefinementCtx;
      export const build = () => z.string().superRefine((value, ctx) => {
        ctx = replacement;
        ctx.addIssue(value);
      });
    `);
    expect(unresolvedAt(data)).toEqual(['function:src/schema.ts#build']);
  });

  it('検証の途中で未解決のcallbackが見つかればcalls辺を追加しない', () => {
    const data = extract(`
      import { z } from 'zod';
      import { persist } from './effects';
      declare function opaque(value: string): boolean;
      const schema = z.object({
        first: z.string().transform((value) => persist(value)),
        second: z.string().refine((value) => opaque(value)),
      });
      export const validate = (value: unknown) => schema.parse(value);
    `);
    expect(unresolvedAt(data)).toContain('function:src/schema.ts#validate');
    expect(data.edges).not.toContainEqual(
      expect.objectContaining({
        from: 'function:src/schema.ts#validate',
        to: 'function:src/effects.ts#persist',
        kind: 'calls',
      }),
    );
  });

  it('循環するschemaを検証済みとしない', () => {
    const data = extract(`
      import { z } from 'zod';
      const schema: z.ZodObject<{ next: z.ZodType }> = z.object({
        next: schema,
      });
      export const validate = (value: unknown) => schema.safeParse(value);
    `);
    expect(unresolvedAt(data)).toContain('function:src/schema.ts#validate');
  });

  it.each([
    [
      '書き換え',
      'const patched = z.string().transform(mapper); patched.optional = unknown; return patched.optional();',
    ],
    ['構築元clone', 'return z.string().transform(mapper).clone().optional();'],
    [
      '未知のschema',
      'return z.string().transform(mapper).pipe(unknown).optional();',
    ],
    ['未知のcallback', 'return z.string().transform(opaque).optional();'],
    [
      '型だけの別factory',
      'return (fake() as ReturnType<typeof z.string>).transform(mapper).optional();',
    ],
    [
      'namespaceの書き換え',
      'z.string = fake; return z.string().transform(mapper).optional();',
    ],
  ])('%sを正規の構築とみなさない', (_kind, action) => {
    const data = extract(`
      import { z } from 'zod';
      declare const unknown: ReturnType<typeof z.string>;
      declare function opaque(value: string): string;
      declare function fake(): unknown;
      const mapper = (value: string) => value;
      export const run = () => { ${action} };
    `);
    const schema = data.source.files.find(
      ({ path }) => path === 'src/schema.ts',
    );
    if (isNil(schema)) throw new Error('fixtureのスキーマがありません。');
    const findOptional = (node: ts.Node): ts.CallExpression | undefined =>
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'optional'
        ? node
        : ts.forEachChild(node, findOptional);
    const optional = findOptional(schema.sourceFile);
    if (isNil(optional))
      throw new Error('fixtureのoptional呼び出しがありません。');
    const syntaxHash = diagnosticSyntaxHash(
      optional,
      createOmitIdentifier(data.index),
    );
    expect(data.diagnostics).toContainEqual(
      expect.objectContaining({
        code: 'UNRESOLVED_CALL',
        anchor: expect.objectContaining({
          ownerId: 'function:src/schema.ts#run',
          syntaxHash,
        }),
      }),
    );
  });
});
