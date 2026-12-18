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
/**
 * Controller の field のキー（7.x の ControllerRenderProps）。
 * field は react-hook-form が作る object で、書き換えなければほかのキーは無い。
 */
const FIELD_REQUIRED_KEYS = ['onChange', 'onBlur', 'value', 'name', 'ref'];
const FIELD_OPTIONAL_KEYS = ['disabled'];

/** 代入・delete・増減の対象になっている式か。 */
const isWriteTarget = (node: ts.Expression) => {
  const parent = node.parent;
  return (
    (ts.isBinaryExpression(parent) &&
      parent.left === node &&
      parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment) ||
    ts.isDeleteExpression(parent) ||
    ((ts.isPrefixUnaryExpression(parent) ||
      ts.isPostfixUnaryExpression(parent)) &&
      (parent.operator === ts.SyntaxKind.PlusPlusToken ||
        parent.operator === ts.SyntaxKind.MinusMinusToken))
  );
};

/** register の結果と Controller の field を spread した属性を、返るキーだけで読む。 */
export const createHookFormRegisterReader = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const { isRhfControllerField, isRhfRegisterCall } = createTrustedCalls(
    context,
    index,
  );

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

  // field の参照が JSX の spread とプロパティの読み取りだけか（キーを足す書き方を除く）。
  const fieldReadOnly = new Map<ts.Symbol, boolean>();
  const isReadOnlyField = (input: ts.Identifier) => {
    const symbol = index.valueSymbol(input);
    const declaration = symbol?.valueDeclaration;
    if (isNil(symbol) || isNil(declaration)) return false;
    const cached = fieldReadOnly.get(symbol);
    if (!isNil(cached)) return cached;
    const name = input.text;
    const escapes = (node: ts.Node): boolean =>
      (ts.isIdentifier(node) &&
        node !== ts.getNameOfDeclaration(declaration) &&
        node.text === name &&
        index.valueSymbol(node) === symbol &&
        !spreadUse(node) &&
        !(
          ts.isPropertyAccessExpression(node.parent) &&
          node.parent.expression === node &&
          !isWriteTarget(node.parent)
        )) ||
      (ts.forEachChild(node, escapes) ?? false);
    const readOnly = !escapes(declaration.getSourceFile());
    fieldReadOnly.set(symbol, readOnly);
    return readOnly;
  };

  const attributesOf = (
    node: ts.Node,
    required: readonly string[],
    optional: readonly string[],
    excluded: ReadonlySet<string>,
  ) => {
    const attributes = new Map<string, BoundValue>();
    for (const key of required)
      if (!excluded.has(key)) attributes.set(key, { kind: 'unknown', node });
    for (const key of optional)
      if (!excluded.has(key))
        attributes.set(key, { kind: 'unknown', node, optional: true });
    return { attributes };
  };

  return (input: ts.Expression) => {
    const expression = unwrapExpression(input);
    if (
      ts.isIdentifier(expression) &&
      isRhfControllerField(expression) &&
      isReadOnlyField(expression)
    )
      return attributesOf(
        input.parent,
        FIELD_REQUIRED_KEYS,
        FIELD_OPTIONAL_KEYS,
        new Set(),
      );
    const excluded = isRhfRegisterCall(expression)
      ? new Set<string>()
      : ts.isIdentifier(expression)
        ? restExclusions(expression)
        : undefined;
    if (isNil(excluded)) return undefined;
    return attributesOf(input.parent, REQUIRED_KEYS, OPTIONAL_KEYS, excluded);
  };
};
