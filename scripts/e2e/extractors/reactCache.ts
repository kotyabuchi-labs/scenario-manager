import { isNil } from 'ramda';
import ts from 'typescript';

import {
  isProgramValueWritten,
  skipParentheses,
  typeOnlyAlias,
} from './localParameterCallers';
import { createTrustedCalls } from './trustedCalls';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

/** react の `cache(fn)` で包んだ const から、包んだ関数を読む。 */
export const createReactCacheReader = (
  context: SourceContext,
  index: SourceIndex,
  trusted = createTrustedCalls(context, index),
) => {
  const { checker } = context;
  /** `const X = cache(fn)` の宣言なら、`cache(fn)` の呼び出しを返す。 */
  const cacheCall = (symbol: ts.Symbol) => {
    const declaration = symbol.valueDeclaration;
    if (
      symbol.declarations?.length !== 1 ||
      isNil(declaration) ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isIdentifier(declaration.name) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      (declaration.parent.flags & ts.NodeFlags.Const) === 0 ||
      isNil(declaration.initializer) ||
      isNil(index.filePath(declaration))
    )
      return undefined;
    const call = skipParentheses(declaration.initializer);
    return ts.isCallExpression(call) &&
      isNil(call.questionDotToken) &&
      call.arguments.length === 1 &&
      trusted.isPackageExport(
        skipParentheses(call.expression),
        'react',
        'cache',
      )
      ? { call, name: declaration.name }
      : undefined;
  };
  /** 参照が `const X = cache(fn)` の X なら、包んだ関数の node と X の宣言の名前を返す。 */
  const read = (reference: ts.Expression) => {
    const callee = skipParentheses(reference);
    if (!ts.isIdentifier(callee)) return undefined;
    const referenced = index.valueSymbol(callee);
    if (isNil(referenced) || typeOnlyAlias(checker, referenced))
      return undefined;
    const symbol =
      (referenced.flags & ts.SymbolFlags.Alias) !== 0
        ? checker.getAliasedSymbol(referenced)
        : referenced;
    if (isProgramValueWritten(context, symbol)) return undefined;
    const wrapper = cacheCall(symbol);
    const argument = wrapper?.call.arguments[0];
    if (isNil(wrapper) || isNil(argument)) return undefined;
    const value = skipParentheses(argument);
    const fn =
      ts.isArrowFunction(value) || ts.isFunctionExpression(value)
        ? value
        : ts.isIdentifier(value)
          ? index.resolveFunction(value)?.node
          : undefined;
    return isNil(fn) ? undefined : { fn, name: wrapper.name };
  };
  return { read };
};
