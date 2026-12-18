import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { spreadUse } from './surfaceObjectSpread';
import { createTrustedCalls } from './trustedCalls';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { BoundValue } from './surfaceTypes';

/**
 * react-hook-form の register が返す object のキー（7.x の UseFormRegisterReturn）。
 * register は毎回この形の新しい object を作るので、ほかのキーは実行時にも無い。
 * react-hook-form を上げたら、型の UseFormRegisterReturn とキーを突き合わせる。
 */
const REQUIRED_KEYS = ['onChange', 'onBlur', 'ref', 'name'];
const OPTIONAL_KEYS = [
  'min',
  'max',
  'maxLength',
  'minLength',
  'pattern',
  'required',
  'disabled',
];

/** register の結果を spread した属性を、register が返すキーだけで読む。 */
export const createHookFormRegisterReader = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const { isRhfRegisterCall } = createTrustedCalls(context, index);

  // 結果は宣言の symbol だけで決まる（frame に依存しない）ので、抽出ごとに覚える。
  const exclusions = new Map<ts.Symbol, ReadonlySet<string> | undefined>();
  /** const { a, ...rest } = register(...) の rest を、JSX の spread でしか使っていないときの除くキー。 */
  const restExclusions = (input: ts.Identifier) => {
    const symbol = index.valueSymbol(input);
    if (isNil(symbol)) return undefined;
    if (!exclusions.has(symbol)) exclusions.set(symbol, readExclusions(symbol));
    return exclusions.get(symbol);
  };
  const readExclusions = (symbol: ts.Symbol) => {
    const declaration = symbol.valueDeclaration;
    if (
      isNil(declaration) ||
      !ts.isBindingElement(declaration) ||
      isNil(declaration.dotDotDotToken) ||
      !ts.isIdentifier(declaration.name) ||
      !ts.isObjectBindingPattern(declaration.parent)
    )
      return undefined;
    const variable = declaration.parent.parent;
    if (
      !ts.isVariableDeclaration(variable) ||
      isNil(variable.initializer) ||
      !ts.isVariableDeclarationList(variable.parent) ||
      (variable.parent.flags & ts.NodeFlags.Const) === 0 ||
      !isRhfRegisterCall(variable.initializer)
    )
      return undefined;
    const excluded = new Set<string>();
    for (const element of declaration.parent.elements) {
      if (element === declaration) continue;
      const property = element.propertyName ?? element.name;
      if (!ts.isIdentifier(property)) return undefined;
      excluded.add(property.text);
    }
    // rest に後からキーを足す書き方を除くため、使い道を JSX の spread だけに限る。
    const name = declaration.name.text;
    const escapes = (node: ts.Node): boolean =>
      (ts.isIdentifier(node) &&
        node !== declaration.name &&
        node.text === name &&
        index.valueSymbol(node) === symbol &&
        !spreadUse(node)) ||
      (ts.forEachChild(node, escapes) ?? false);
    return escapes(declaration.getSourceFile()) ? undefined : excluded;
  };

  return (input: ts.Expression) => {
    const expression = unwrapExpression(input);
    const excluded = isRhfRegisterCall(expression)
      ? new Set<string>()
      : ts.isIdentifier(expression)
        ? restExclusions(expression)
        : undefined;
    if (isNil(excluded)) return undefined;
    const node = input.parent;
    const attributes = new Map<string, BoundValue>();
    for (const key of REQUIRED_KEYS)
      if (!excluded.has(key)) attributes.set(key, { kind: 'unknown', node });
    for (const key of OPTIONAL_KEYS)
      if (!excluded.has(key))
        attributes.set(key, { kind: 'unknown', node, optional: true });
    return { attributes };
  };
};
