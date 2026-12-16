import { isNil } from 'ramda';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { isWritten } from './writeTargets';

const targetIn = (source: string) => {
  const file = ts.createSourceFile(
    'fixture.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const find = (node: ts.Node): ts.Node | undefined => {
    if (
      ((ts.isShorthandPropertyAssignment(node) ||
        ts.isPropertyAccessExpression(node)) &&
        node.name.text === 'target') ||
      (ts.isIdentifier(node) && node.text === 'target')
    )
      return node;
    return ts.forEachChild(node, find);
  };
  const target = find(file);
  if (isNil(target))
    throw new Error('fixtureに書き込みの検査対象がありません。');
  return target;
};

describe('代入先の検出', () => {
  it.each([
    ['代入の左辺', 'target = value;'],
    ['算術の複合代入', 'target += value;'],
    ['null合体代入', 'target ??= value;'],
    ['ビット排他的論理和の複合代入', 'target ^= value;'],
    ['前置インクリメント', '++target;'],
    ['前置デクリメント', '--target;'],
    ['後置インクリメント', 'target++;'],
    ['後置デクリメント', 'target--;'],
    ['for-in の左辺', 'for (target in source) {}'],
    ['for-of の左辺', 'for (target of source) {}'],
    ['delete の対象', 'delete object.target;'],
    ['括弧付きの代入先', '(target) = value;'],
    ['as 付きの代入先', '(target as unknown) = value;'],
    ['非nullアサーション付きの代入先', 'target! = value;'],
    ['山括弧の型アサーション付きの代入先', '(<unknown>target) = value;'],
    ['配列の分割代入', '[target] = source;'],
    ['配列の残余要素', '[...target] = source;'],
    ['オブジェクトの省略記法による分割代入', '({ target } = source);'],
    ['オブジェクトの残余プロパティ', '({ ...target } = source);'],
    ['プロパティの値を別名にする分割代入', '({ key: target } = source);'],
  ])('%sを書き込みとして扱う', (_name, source) => {
    expect(isWritten(targetIn(source))).toBe(true);
  });

  it.each([
    ['代入の右辺', 'value = target;'],
    ['代入を伴わない二項演算', 'target + value;'],
    ['in 演算子の左辺', 'target in source;'],
    ['否定演算子のオペランド', '!target;'],
    ['for-in の右辺', 'for (key in target) {}'],
    ['for-of の右辺', 'for (value of target) {}'],
    ['書き込むプロパティのレシーバー', 'target.key = value;'],
    ['分割代入で参照するプロパティ名', '({ target: value } = source);'],
  ])('%sを読み取りとして扱う', (_name, source) => {
    expect(isWritten(targetIn(source))).toBe(false);
  });
});
