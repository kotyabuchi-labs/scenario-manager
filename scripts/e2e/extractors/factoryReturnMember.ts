import { isNil } from 'ramda';
import ts from 'typescript';

import { singleReturn } from '../sourceIndex';
import {
  isProgramValueWritten,
  readObjectLiteralMember,
  skipParentheses,
  typeOnlyAlias,
} from './localParameterCallers';
import { createReactCacheReader } from './reactCache';
import { createTrustedCalls } from './trustedCalls';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

/** 同じプロジェクトの関数の単一のobject戻り値から、確定したメンバーを読む。 */
export const createFactoryReturnMember = (
  context: SourceContext,
  index: SourceIndex,
  trusted = createTrustedCalls(context, index),
  reactCache = createReactCacheReader(context, index, trusted),
) => {
  const { checker } = context;
  const readMember = (input: ts.Expression, key: string) => {
    let value = skipParentheses(input);
    const seen = new Set<ts.Node>();
    while (ts.isIdentifier(value)) {
      if (seen.has(value)) return undefined;
      seen.add(value);
      const symbol = index.valueSymbol(value);
      if (
        isNil(symbol) ||
        isProgramValueWritten(context, symbol) ||
        trusted.hasPropertyWrite(value, key)
      )
        return undefined;
      const alias = trusted.alias(value);
      if (isNil(alias) || isNil(index.filePath(alias))) return undefined;
      value = skipParentheses(alias);
    }
    const receiver = value;
    const awaited = ts.isAwaitExpression(receiver);
    const call = awaited ? skipParentheses(receiver.expression) : receiver;
    if (
      !ts.isCallExpression(call) ||
      call.questionDotToken ||
      call.arguments.some(ts.isSpreadElement)
    )
      return undefined;
    const callee = skipParentheses(call.expression);
    const reference = ts.isIdentifier(callee)
      ? callee
      : ts.isPropertyAccessExpression(callee) &&
          !isNil(trusted.importOrigin(callee))
        ? callee.name
        : undefined;
    if (isNil(reference)) return undefined;
    const symbol = index.valueSymbol(reference);
    if (
      isNil(symbol) ||
      typeOnlyAlias(checker, symbol) ||
      isProgramValueWritten(context, symbol)
    )
      return undefined;
    // react の cache(fn) で包んだ const なら、包んだ関数の戻り値を読む。
    const fn =
      index.resolveSymbol(symbol)?.node ?? reactCache.read(reference)?.fn;
    if (
      isNil(fn) ||
      (!ts.isFunctionDeclaration(fn) &&
        !ts.isArrowFunction(fn) &&
        !ts.isFunctionExpression(fn)) ||
      ('asteriskToken' in fn && !isNil(fn.asteriskToken)) ||
      awaited !==
        (ts
          .getModifiers(fn)
          ?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword) ??
          false)
    )
      return undefined;
    if (ts.isFunctionDeclaration(fn) && !isNil(fn.name)) {
      const declaration = index.valueSymbol(fn.name);
      if (!isNil(declaration) && isProgramValueWritten(context, declaration))
        return undefined;
    }
    const returned = singleReturn(fn.body);
    if (isNil(returned)) return undefined;
    const member = readObjectLiteralMember(returned, key);
    return member?.kind === 'bound'
      ? { expression: member.expression, fn, call }
      : undefined;
  };

  const read = (input: ts.Expression) => {
    const value = skipParentheses(input);
    if (ts.isPropertyAccessExpression(value) && !value.questionDotToken)
      return readMember(value.expression, value.name.text);
    if (!ts.isIdentifier(value)) return undefined;
    const symbol = index.valueSymbol(value);
    const binding = symbol?.valueDeclaration;
    if (
      isNil(symbol) ||
      isProgramValueWritten(context, symbol) ||
      isNil(binding) ||
      !ts.isBindingElement(binding) ||
      !ts.isObjectBindingPattern(binding.parent)
    )
      return undefined;
    const pattern = binding.parent;
    const declaration = pattern.parent;
    if (
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      (declaration.parent.flags & ts.NodeFlags.Const) === 0 ||
      isNil(declaration.initializer) ||
      pattern.elements.some(
        (element) =>
          !isNil(element.initializer) ||
          !isNil(element.dotDotDotToken) ||
          !ts.isIdentifier(element.name) ||
          (!isNil(element.propertyName) &&
            !ts.isIdentifier(element.propertyName) &&
            !ts.isStringLiteralLike(element.propertyName)),
      )
    )
      return undefined;
    const key = binding.propertyName ?? binding.name;
    return ts.isIdentifier(key) || ts.isStringLiteralLike(key)
      ? readMember(declaration.initializer, key.text)
      : undefined;
  };
  return { read, readMember };
};
