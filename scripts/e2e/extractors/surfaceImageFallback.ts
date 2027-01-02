import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { createTrustedCalls } from './trustedCalls';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

const isFixedValue = (node: ts.Expression) =>
  node.kind === ts.SyntaxKind.TrueKeyword ||
  node.kind === ts.SyntaxKind.FalseKeyword ||
  ts.isStringLiteralLike(node) ||
  ts.isNumericLiteral(node);

/**
 * 画像の読み込みに失敗したとき、その部品の state に決まった値を入れるだけの onError かを読む。
 * 利用者の操作でも、外へ届く処理でもなく、代わりの表示に切り替わるだけなので、未対応の操作にしない。
 */
export const createImageFallbackReader = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const { isUseStateSetter } = createTrustedCalls(context, index);
  return (node: ts.Node) => {
    if (
      !ts.isJsxAttribute(node) ||
      isNil(node.initializer) ||
      !ts.isJsxExpression(node.initializer) ||
      isNil(node.initializer.expression)
    )
      return false;
    const handler = unwrapExpression(node.initializer.expression);
    if (!ts.isArrowFunction(handler) || ts.isBlock(handler.body)) return false;
    const call = unwrapExpression(handler.body);
    return (
      ts.isCallExpression(call) &&
      call.arguments.every(isFixedValue) &&
      isUseStateSetter(call.expression)
    );
  };
};
