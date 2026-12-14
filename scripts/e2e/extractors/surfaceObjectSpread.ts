import { isNil } from 'ramda';
import ts from 'typescript';

import type { FunctionNode, SourceIndex } from '../sourceIndex';
import type { BoundValue, Frame } from './surfaceTypes';

type Field = { name: string; value: ts.Expression; source: ts.Node };

const isTransparent = (
  node: ts.Node,
): node is
  | ts.ParenthesizedExpression
  | ts.AsExpression
  | ts.TypeAssertion
  | ts.SatisfiesExpression
  | ts.NonNullExpression =>
  ts.isParenthesizedExpression(node) ||
  ts.isAsExpression(node) ||
  ts.isTypeAssertionExpression(node) ||
  ts.isSatisfiesExpression(node) ||
  ts.isNonNullExpression(node);

const unwrap = (input: ts.Expression): ts.Expression => {
  let node = input;
  while (isTransparent(node)) node = node.expression;
  return node;
};

/** 追加されると描画内容や転送先が変わり、キー単位の未確定では表せないキー。 */
const OPAQUE_KEYS = new Set(['__proto__', 'children', 'key', 'ref', 'render']);

const plainKey = (property: ts.ObjectLiteralElementLike) => {
  if (
    (!ts.isPropertyAssignment(property) &&
      !ts.isShorthandPropertyAssignment(property)) ||
    (ts.isShorthandPropertyAssignment(property) &&
      property.objectAssignmentInitializer)
  )
    return undefined;
  const { name } = property;
  if (!ts.isIdentifier(name) && !ts.isStringLiteral(name)) return undefined;
  const key = name.text;
  if (OPAQUE_KEYS.has(key) || /^on[A-Z]/u.test(key)) return undefined;
  return key;
};

/**
 * インライン条件式の一方が空のobject literalのとき、他方が追加し得る通常のown propertyを返す。
 * キーだけを確定し、値の由来は確定しない。読めないキーが1つでもあれば全体を不明にする。
 */
export const optionalObjectSpreadKeys = (input: ts.Expression) => {
  const expression = unwrap(input);
  if (!ts.isConditionalExpression(expression)) return undefined;
  const whenTrue = unwrap(expression.whenTrue);
  const whenFalse = unwrap(expression.whenFalse);
  if (
    !ts.isObjectLiteralExpression(whenTrue) ||
    !ts.isObjectLiteralExpression(whenFalse)
  )
    return undefined;
  const populated = whenTrue.properties.length === 0 ? whenFalse : whenTrue;
  const empty = populated === whenTrue ? whenFalse : whenTrue;
  if (empty.properties.length !== 0 || populated.properties.length === 0)
    return undefined;
  const keys: string[] = [];
  for (const property of populated.properties) {
    const key = plainKey(property);
    if (isNil(key) || keys.includes(key)) return undefined;
    keys.push(key);
  }
  return keys;
};

const enclosingFunction = (node: ts.Node) => {
  let parent = node.parent;
  while (parent && !ts.isFunctionLike(parent)) parent = parent.parent;
  return parent;
};

const spreadUse = (node: ts.Identifier) => {
  let expression: ts.Node = node;
  while (
    isTransparent(expression.parent) &&
    expression.parent.expression === expression
  )
    expression = expression.parent;
  return (
    ts.isJsxSpreadAttribute(expression.parent) &&
    expression.parent.expression === expression
  );
};

const bindingName = (declaration: ts.Declaration | undefined) => {
  if (
    declaration &&
    (ts.isVariableDeclaration(declaration) ||
      ts.isBindingElement(declaration) ||
      ts.isParameter(declaration) ||
      ts.isImportSpecifier(declaration) ||
      ts.isImportClause(declaration) ||
      ts.isNamespaceImport(declaration) ||
      ts.isFunctionDeclaration(declaration))
  ) {
    const name = declaration.name;
    if (name && ts.isIdentifier(name)) return name;
  }
  return undefined;
};

/** 通常のown propertyだけを持つJSX専用の定数を、供給時のframeで扱う。 */
export const createObjectSpreadReader = (
  checker: ts.TypeChecker,
  index: SourceIndex,
) => {
  const literalFields = new WeakMap<
    ts.ObjectLiteralExpression,
    readonly Field[] | null
  >();
  const spreadOnly = new WeakMap<ts.VariableDeclaration, boolean>();
  const valueSymbol = (node: ts.Identifier) =>
    ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
      ? checker.getShorthandAssignmentValueSymbol(node.parent)
      : checker.getSymbolAtLocation(node);

  const fields = (literal: ts.ObjectLiteralExpression) => {
    const result: Field[] = [];
    for (const property of literal.properties) {
      if (
        !ts.isPropertyAssignment(property) &&
        !ts.isShorthandPropertyAssignment(property)
      )
        return null;
      const { name } = property;
      if (
        (!ts.isIdentifier(name) && !ts.isStringLiteral(name)) ||
        name.text === '__proto__'
      )
        return null;
      if (ts.isPropertyAssignment(property)) {
        result.push({
          name: name.text,
          value: property.initializer,
          source: property,
        });
      } else {
        // shorthandのname自身はproperty symbolなので、同じvalue symbolを指す宣言名を使う。
        const symbol = checker.getShorthandAssignmentValueSymbol(property);
        const value = bindingName(
          symbol?.valueDeclaration ?? symbol?.declarations?.[0],
        );
        if (
          property.objectAssignmentInitializer ||
          !value ||
          !symbol ||
          checker.getSymbolAtLocation(value) !== symbol
        )
          return null;
        result.push({ name: name.text, value, source: property });
      }
    }
    return result;
  };

  const onlySpreadUses = (
    owner: FunctionNode,
    declaration: ts.VariableDeclaration,
    symbol: ts.Symbol,
  ) => {
    const cached = spreadOnly.get(declaration);
    if (!isNil(cached)) return cached;
    const visit = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== declaration.name &&
        valueSymbol(node) === symbol &&
        (enclosingFunction(node) !== owner ||
          !spreadUse(node) ||
          node.getStart() < declaration.getEnd())
      )
        return true;
      return ts.forEachChild(node, visit);
    };
    const safe = !visit(owner.body);
    spreadOnly.set(declaration, safe);
    return safe;
  };

  const localLiteral = (node: ts.Identifier, owner: FunctionNode) => {
    const symbol = valueSymbol(node);
    const declaration = symbol?.valueDeclaration;
    if (
      !symbol ||
      !declaration ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      (declaration.parent.flags & ts.NodeFlags.Const) === 0 ||
      enclosingFunction(declaration) !== owner ||
      !declaration.initializer
    )
      return undefined;
    const literal = unwrap(declaration.initializer);
    if (
      ts.isObjectLiteralExpression(literal) &&
      onlySpreadUses(owner, declaration, symbol)
    )
      return literal;
    return undefined;
  };

  return (frame: Frame, input: ts.Expression, owner: FunctionNode) => {
    const expression = unwrap(input);
    const literal = ts.isObjectLiteralExpression(expression)
      ? expression
      : ts.isIdentifier(expression)
        ? localLiteral(expression, owner)
        : undefined;
    if (!literal) return undefined;
    if (!literalFields.has(literal))
      literalFields.set(literal, fields(literal));
    const attributes = literalFields.get(literal);
    if (!attributes) return undefined;
    return new Map<string, BoundValue>(
      attributes.map(({ name, value, source }) => [
        name,
        {
          kind: 'bound',
          expression: value,
          frame,
          source: index.location(source),
          sourceNode: source,
        },
      ]),
    );
  };
};
