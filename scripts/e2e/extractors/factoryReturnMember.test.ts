import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { createSourceFixture } from '../fixtures/createSource';
import { createSourceIndex } from '../sourceIndex';
import { createFactoryReturnMember } from './factoryReturnMember';

const inspect = (
  factory: string,
  usage: string,
  extra: Record<string, string> = {},
  importStatement = "import { factory } from './factory';",
) => {
  const context = createSourceFixture({
    'src/factory.ts': factory,
    'src/consumer.ts': `${importStatement}
      export async function run() { ${usage} }`,
    ...extra,
  });
  const index = createSourceIndex(context);
  const run = index.functions.find(({ name }) => name === 'run')?.node;
  if (isNil(run) || !ts.isBlock(run.body))
    throw new Error('fixtureがありません。');
  const last = run.body.statements.at(-1);
  if (
    isNil(last) ||
    !ts.isExpressionStatement(last) ||
    !ts.isCallExpression(last.expression)
  )
    throw new Error('メンバー呼び出しがありません。');
  return createFactoryReturnMember(context, index).read(
    last.expression.expression,
  );
};

const factory = 'export function factory() { return { revert: () => {} }; }';

describe('factoryReturnMember', () => {
  it.each([
    'factory().revert();',
    'const { revert } = factory(); revert();',
    'const { revert: undo } = factory(); undo();',
    'const draft = factory(); draft.revert();',
    'const draft = factory(); const { revert } = draft; revert();',
  ])('同一プロジェクトの単一の戻り値を読む: %s', (usage) => {
    const result = inspect(
      'export function factory() { const revert = () => {}; return { revert }; }',
      usage,
    );
    expect(result?.expression.getText()).toBe('revert');
    expect(result?.fn.getSourceFile().fileName).toContain('factory.ts');
  });

  it.each([
    '(await factory()).revert();',
    'const { revert } = await factory(); revert();',
  ])('awaitしたasync関数の戻り値を読む: %s', (usage) => {
    const result = inspect(
      'export async function factory() { return { revert: () => {} }; }',
      usage,
    );
    expect(result?.expression.getText()).toBe('() => {}');
  });

  it.each([
    [
      'returnが複数',
      'export function factory() { if (true) return {}; return { revert: () => {} }; }',
      'factory().revert();',
    ],
    [
      'spread',
      'export function factory() { return { ...{}, revert: () => {} }; }',
      'factory().revert();',
    ],
    [
      '計算キー',
      'export function factory() { return { ["revert"]: () => {} }; }',
      'factory().revert();',
    ],
    ['let', factory, 'let { revert } = factory(); revert();'],
    ['letのobject', factory, 'let draft = factory(); draft.revert();'],
    [
      'awaitなし',
      'export async function factory() { return { revert: () => {} }; }',
      'factory().revert();',
    ],
    ['既定値', factory, 'const { revert = () => {} } = factory(); revert();'],
    ['rest', factory, 'const { revert, ...rest } = factory(); revert();'],
    [
      'ネスト',
      'export function factory() { return { revert: () => {}, nested: {} }; }',
      'const { revert, nested: { x } } = factory(); revert();',
    ],
    [
      '書き換え',
      factory,
      'const draft = factory(); draft.revert = () => {}; draft.revert();',
    ],
    [
      '循環するconst',
      factory,
      'const draft = other; const other = draft; draft.revert();',
    ],
    [
      'objectの再代入',
      factory,
      'const draft = factory(); draft = {}; draft.revert();',
    ],
    ['optional call', factory, '(factory?.()).revert();'],
    ['spread引数', factory, 'factory(...[]).revert();'],
    [
      'factoryの再代入',
      'export const factory = () => ({ revert: () => {} }); factory = () => ({});',
      'factory().revert();',
    ],
    [
      'generator',
      'export function* factory() { return { revert: () => {} }; }',
      'factory().revert();',
    ],
    [
      '別名の参照先の関数宣言の再代入',
      `${factory} factory = () => ({});`,
      'const alias = factory; alias().revert();',
    ],
    [
      '存在しないメンバー',
      'export function factory() { return { other: () => {} }; }',
      'factory().revert();',
    ],
    ['optional member', factory, 'factory()?.revert();'],
    [
      '分割代入した関数の再代入',
      factory,
      'const { revert } = factory(); revert = () => {}; revert();',
    ],
  ])('%sは未解決のままにする', (_name, source, usage) => {
    expect(inspect(source, usage)).toBeUndefined();
  });

  it('型専用importのfactoryを呼び出しても戻り値を解決しない', () => {
    expect(
      inspect(
        factory,
        'factory().revert();',
        {},
        "import type { factory } from './factory';",
      ),
    ).toBeUndefined();
  });

  it('抽出対象外のファイルで初期化されたグローバルobjectを解決しない', () => {
    expect(
      inspect(factory, 'draft.revert();', {
        'src/global.ts':
          'function createGlobalDraft() { return { revert: () => {} }; }',
        'src/excluded.test.ts': 'const draft = createGlobalDraft();',
      }),
    ).toBeUndefined();
  });
});
