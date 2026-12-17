import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';

import type { SourceContext } from '../source';

type Item = { key: string; bindings: ReadonlyMap<ts.Symbol, ts.Expression> };

const part = (expression: ts.Expression) => {
  const node = unwrapExpression(expression);
  return ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)
    ? node
    : undefined;
};

const isDirectMap = (receiver: ts.Expression) => {
  const member = receiver.parent;
  return (
    ts.isPropertyAccessExpression(member) &&
    member.expression === receiver &&
    member.name.text === 'map' &&
    !member.questionDotToken &&
    ts.isCallExpression(member.parent) &&
    member.parent.expression === member &&
    !member.parent.questionDotToken
  );
};

const changesBinding = (
  checker: ts.TypeChecker,
  body: ts.Node,
  symbols: ReadonlySet<ts.Symbol>,
) => {
  const containsBinding = (node: ts.Node): boolean => {
    if (ts.isIdentifier(node)) {
      const parent = node.parent;
      const symbol = ts.isShorthandPropertyAssignment(parent)
        ? checker.getShorthandAssignmentValueSymbol(parent)
        : checker.getSymbolAtLocation(node);
      return symbol !== undefined && symbols.has(symbol);
    }
    return ts.forEachChild(node, containsBinding) === true;
  };
  const visit = (node: ts.Node): boolean => {
    const target =
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
        ? node.left
        : (ts.isPrefixUnaryExpression(node) ||
              ts.isPostfixUnaryExpression(node)) &&
            (node.operator === ts.SyntaxKind.PlusPlusToken ||
              node.operator === ts.SyntaxKind.MinusMinusToken)
          ? node.operand
          : ts.isForOfStatement(node) || ts.isForInStatement(node)
            ? node.initializer
            : undefined;
    return (
      (target !== undefined && containsBinding(target)) ||
      ts.forEachChild(node, visit) === true
    );
  };
  return visit(body);
};

/** 同じファイルから直接参照する固定データだけを、標準mapのJSXへ結び付ける。 */
export const createArrayMapReader = ({ checker, program }: SourceContext) => {
  const method = (name: ts.Node, owners: readonly string[]) => {
    const nodes = checker.getSymbolAtLocation(name)?.declarations;
    return (
      nodes?.length &&
      nodes.every(
        (item) =>
          program.isSourceFileDefaultLibrary(item.getSourceFile()) &&
          ts.isMethodSignature(item) &&
          ts.isInterfaceDeclaration(item.parent) &&
          owners.includes(item.parent.name.text),
      )
    );
  };
  const calls = new WeakMap<
    ts.CallExpression,
    {
      body: ts.JsxElement | ts.JsxSelfClosingElement;
      items: Item[];
      receiver: string;
    } | null
  >();
  const receiverLiteral = (input: ts.Identifier) => {
    const symbol = checker.getSymbolAtLocation(input);
    const declaration = symbol?.valueDeclaration;
    if (
      !symbol ||
      !declaration ||
      !ts.isVariableDeclaration(declaration) ||
      declaration.getSourceFile() !== input.getSourceFile() ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) ||
      !ts.isVariableStatement(declaration.parent.parent) ||
      declaration.parent.parent.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
      ) ||
      !declaration.initializer ||
      declaration.getEnd() > input.getStart()
    )
      return undefined;
    const literal = unwrapExpression(declaration.initializer);
    if (!ts.isArrayLiteralExpression(literal)) return undefined;
    const onlyScalarItems = literal.elements.every(part);
    const otherMapDoesNotReceiveArray = (node: ts.Identifier) => {
      if (!onlyScalarItems || !isDirectMap(node)) return false;
      const other = node.parent.parent;
      if (!ts.isCallExpression(other) || other.arguments.length !== 1)
        return false;
      const callback = other.arguments[0];
      return (
        callback !== undefined &&
        ts.isArrowFunction(callback) &&
        !callback.modifiers?.length &&
        callback.parameters.length <= 1 &&
        callback.parameters.every(
          (parameter) =>
            ts.isIdentifier(parameter.name) && !parameter.dotDotDotToken,
        )
      );
    };
    const changesOrEscapes = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== declaration.name &&
        node !== input
      ) {
        const parent = node.parent;
        const reference = ts.isShorthandPropertyAssignment(parent)
          ? checker.getShorthandAssignmentValueSymbol(parent)
          : ts.isExportSpecifier(parent)
            ? checker.getExportSpecifierLocalTargetSymbol(parent)
            : checker.getSymbolAtLocation(node);
        if (reference === symbol && !otherMapDoesNotReceiveArray(node))
          return true;
        if (
          node.text === 'Array' &&
          !ts.isTypeReferenceNode(parent) &&
          reference?.declarations?.some((item) =>
            program.isSourceFileDefaultLibrary(item.getSourceFile()),
          )
        ) {
          const base =
            ts.isPropertyAccessExpression(parent) && parent.name === node
              ? parent
              : node;
          const use = base.parent;
          if (
            !ts.isPropertyAccessExpression(use) ||
            use.expression !== base ||
            use.name.text === 'prototype'
          )
            return true;
        }
      }
      return ts.forEachChild(node, changesOrEscapes);
    };
    return changesOrEscapes(input.getSourceFile()) ? undefined : literal;
  };

  const prove = (call: ts.CallExpression) => {
    const member = call.expression;
    if (
      !ts.isPropertyAccessExpression(member) ||
      !isDirectMap(member.expression) ||
      call.arguments.length !== 1
    )
      return undefined;
    if (!method(member.name, ['Array', 'ReadonlyArray'])) return undefined;
    const receiver = member.expression;
    let unwrapped: ts.Expression = receiver;
    while (
      ts.isParenthesizedExpression(unwrapped) ||
      ts.isAsExpression(unwrapped) ||
      ts.isTypeAssertionExpression(unwrapped)
    )
      unwrapped = unwrapped.expression;
    const literal = ts.isArrayLiteralExpression(unwrapped)
      ? unwrapped
      : ts.isIdentifier(receiver)
        ? receiverLiteral(receiver)
        : undefined;
    const callback = call.arguments[0];
    if (
      isNil(literal) ||
      literal.elements.length > 16 ||
      !callback ||
      !ts.isArrowFunction(callback) ||
      callback.modifiers?.length ||
      callback.parameters.length !== 1
    )
      return undefined;
    const parameter = callback.parameters[0];
    if (!parameter || parameter.initializer || parameter.dotDotDotToken)
      return undefined;
    const body = ts.isBlock(callback.body)
      ? undefined
      : unwrapExpression(callback.body);
    if (!body || !(ts.isJsxElement(body) || ts.isJsxSelfClosingElement(body)))
      return undefined;
    const opening = ts.isJsxElement(body) ? body.openingElement : body;
    if (opening.attributes.properties.some(ts.isJsxSpreadAttribute))
      return undefined;
    const keyAttributes = opening.attributes.properties.filter(
      (attribute) =>
        ts.isJsxAttribute(attribute) && attribute.name.getText() === 'key',
    );
    const keyAttribute = keyAttributes[0];
    if (
      keyAttributes.length !== 1 ||
      !keyAttribute ||
      !ts.isJsxAttribute(keyAttribute) ||
      !keyAttribute.initializer ||
      !ts.isJsxExpression(keyAttribute.initializer) ||
      !keyAttribute.initializer.expression ||
      !ts.isIdentifier(keyAttribute.initializer.expression)
    )
      return undefined;
    const keySymbol = checker.getSymbolAtLocation(
      keyAttribute.initializer.expression,
    );
    if (!keySymbol) return undefined;

    const pattern = parameter.name;
    const names = new Map<string, ts.Symbol>();
    if (ts.isIdentifier(pattern)) {
      const symbol = checker.getSymbolAtLocation(pattern);
      if (!symbol) return undefined;
      names.set('', symbol);
    } else if (ts.isObjectBindingPattern(pattern)) {
      for (const item of pattern.elements) {
        const property = item.propertyName ?? item.name;
        if (
          item.initializer ||
          item.dotDotDotToken ||
          !ts.isIdentifier(item.name) ||
          !ts.isIdentifier(property) ||
          names.has(property.text)
        )
          return undefined;
        const symbol = checker.getSymbolAtLocation(item.name);
        if (!symbol) return undefined;
        names.set(property.text, symbol);
      }
    } else return undefined;

    const symbols = new Set(names.values());
    if (!symbols.has(keySymbol) || changesBinding(checker, body, symbols))
      return undefined;
    const items: Item[] = [];
    const keys = new Set<string>();
    for (const row of literal.elements) {
      const bindings = new Map<ts.Symbol, ts.Expression>();
      if (ts.isIdentifier(pattern)) {
        const value = part(row);
        if (!value) return undefined;
        bindings.set(keySymbol, value);
      } else {
        if (!ts.isObjectLiteralExpression(row)) return undefined;
        const fields = new Map<string, ts.Expression>();
        for (const field of row.properties) {
          if (
            !ts.isPropertyAssignment(field) ||
            !ts.isIdentifier(field.name) ||
            field.name.text === '__proto__' ||
            fields.has(field.name.text)
          )
            return undefined;
          const value = part(field.initializer);
          if (!value) return undefined;
          fields.set(field.name.text, value);
        }
        for (const [name, symbol] of names) {
          const value = fields.get(name);
          if (!value) return undefined;
          bindings.set(symbol, value);
        }
      }
      const value = bindings.get(keySymbol);
      const key = value && part(value);
      if (!key) return undefined;
      const identity = ts.isNumericLiteral(key)
        ? String(Number(key.text))
        : key.text;
      if (keys.has(identity)) return undefined;
      keys.add(identity);
      items.push({ key: identity, bindings });
    }
    return {
      body,
      items,
      receiver: ts.isIdentifier(receiver) ? receiver.text : '[]',
    };
  };
  const read = (call: ts.CallExpression) => {
    if (!calls.has(call)) calls.set(call, prove(call) ?? null);
    return calls.get(call) ?? undefined;
  };

  /** 固定長のArray.fromが、操作や子を持たない装飾divだけを描画する形を認定する。 */
  const provePassiveFrom = (call: ts.CallExpression) => {
    const map = call.expression;
    if (
      !ts.isPropertyAccessExpression(map) ||
      !isDirectMap(map.expression) ||
      !ts.isCallExpression(map.expression) ||
      map.expression.questionDotToken ||
      map.expression.arguments.length !== 1 ||
      call.arguments.length !== 1
    )
      return undefined;
    const from = map.expression.expression;
    const input = map.expression.arguments[0];
    const render = call.arguments[0];
    if (
      !ts.isPropertyAccessExpression(from) ||
      from.questionDotToken ||
      from.name.text !== 'from' ||
      !ts.isIdentifier(from.expression) ||
      from.expression.text !== 'Array' ||
      !input ||
      !ts.isObjectLiteralExpression(input) ||
      input.properties.length !== 1 ||
      !render ||
      !ts.isArrowFunction(render) ||
      render.modifiers?.length ||
      ts.isBlock(render.body)
    )
      return undefined;
    if (
      !method(from.name, ['ArrayConstructor']) ||
      !method(map.name, ['Array', 'ReadonlyArray'])
    )
      return undefined;
    const count = input.properties[0];
    const body = unwrapExpression(render.body);
    if (
      !count ||
      !(
        ts.isPropertyAssignment(count) ||
        ts.isShorthandPropertyAssignment(count)
      ) ||
      !ts.isIdentifier(count.name) ||
      count.name.text !== 'length' ||
      !ts.isJsxSelfClosingElement(body) ||
      !ts.isIdentifier(body.tagName) ||
      body.tagName.text !== 'div' ||
      !body.attributes.properties.every(
        (prop) =>
          ts.isJsxAttribute(prop) &&
          ts.isIdentifier(prop.name) &&
          ['key', 'className'].includes(prop.name.text),
      )
    )
      return undefined;

    // 標準Arrayを他の経路で参照するファイルでは、prototypeやfromの変更を否定しない。
    const standardArray = checker.getSymbolAtLocation(from.expression);
    if (
      !standardArray?.valueDeclaration ||
      !program.isSourceFileDefaultLibrary(
        standardArray.valueDeclaration.getSourceFile(),
      )
    )
      return undefined;
    const escapes = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== from.expression &&
        !ts.isTypeReferenceNode(node.parent) &&
        (ts.isShorthandPropertyAssignment(node.parent)
          ? checker.getShorthandAssignmentValueSymbol(node.parent)
          : checker.getSymbolAtLocation(node)) === standardArray
      )
        return true;
      return ts.forEachChild(node, escapes);
    };
    if (escapes(call.getSourceFile())) return undefined;
    if (ts.isPropertyAssignment(count)) return count.initializer;
    const binding =
      checker.getShorthandAssignmentValueSymbol(count)?.valueDeclaration;
    return binding &&
      (ts.isVariableDeclaration(binding) ||
        ts.isBindingElement(binding) ||
        ts.isParameter(binding)) &&
      ts.isIdentifier(binding.name)
      ? binding.name
      : undefined;
  };
  const passiveLengths = new WeakMap<ts.CallExpression, ts.Expression | null>();
  const passiveFromLength = (call: ts.CallExpression) => {
    if (!passiveLengths.has(call))
      passiveLengths.set(call, provePassiveFrom(call) ?? null);
    return passiveLengths.get(call) ?? undefined;
  };
  return { read, passiveFromLength };
};
