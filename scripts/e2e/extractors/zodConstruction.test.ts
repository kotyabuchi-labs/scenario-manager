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

const extract = (body: string) => {
  const source = createSourceFixture({
    'src/schema.ts': body,
    'src/effects.ts':
      'export function persist(value: string) { return value; }',
    'node_modules/zod/index.d.ts': "export * as z from './v4/classic/schemas';",
    'node_modules/zod/v4/classic/schemas.d.ts': `
      export interface ZodType {
        transform(callback: (value: string) => string): ZodType;
        refine(callback: (value: string) => boolean): ZodType;
        pipe(other: ZodType): ZodType;
        min(n: number): ZodType;
        optional(): ZodType;
        default(value: string): ZodType;
        clone(): ZodType;
        parse(input: unknown): string;
        safeParse(input: unknown): unknown;
      }
      export declare function string(): ZodType;
    `,
  });
  const index = createSourceIndex(source);
  return { ...extractDependencies(source, index), source, index };
};

const unresolvedAt = (data: ReturnType<typeof extract>) =>
  data.diagnostics
    .filter((issue) => issue.code === 'UNRESOLVED_CALL')
    .map((issue) => issue.anchor?.ownerId);

describe('Zodのスキーマ構築に続くメソッド', () => {
  it('正規の構築チェーンと実際の検証処理を分ける', () => {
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
      'function:src/schema.ts#parseInput',
      'function:src/schema.ts#validate',
    ]);
    expect(data.edges).toContainEqual(
      expect.objectContaining({
        from: 'function:src/schema.ts#mapper',
        to: 'function:src/effects.ts#persist',
        kind: 'calls',
      }),
    );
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
