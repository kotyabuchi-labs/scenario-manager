import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { isArrayOrTupleType, standardMethod } from './standardLibrary';
import { functionReturns } from './surfaceAdapters';
import { jsxAttributeName, logicalRenderOperators } from './surfaceLocator';
import {
  createStaticConstantReader,
  staticObjectFields,
} from './surfaceObjectSpread';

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

/** 描画中に項目またはそのメンバーを書き換えていないことを調べる。 */
export const changesBinding = (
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
      return !isNil(symbol) && symbols.has(symbol);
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
          : ts.isDeleteExpression(node)
            ? node.expression
            : ts.isForOfStatement(node) || ts.isForInStatement(node)
              ? node.initializer
              : undefined;
    return (
      (!isNil(target) && containsBinding(target)) ||
      ts.forEachChild(node, visit) === true
    );
  };
  return visit(body);
};

/** 標準mapの固定データと、実行時のデータの描画を読み取る。 */
export const createArrayMapReader = (
  context: SourceContext,
  constants = createStaticConstantReader(context),
) => {
  const { checker, program } = context;
  const method = (name: ts.Node, owners: readonly string[]) =>
    standardMethod(context, name, owners);
  const calls = new WeakMap<
    ts.CallExpression,
    {
      body: ts.JsxElement | ts.JsxSelfClosingElement;
      items: Item[];
      receiver: string;
      operation: 'map' | 'values';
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
    return constants.safeArrayMethods(input.getSourceFile()) &&
      constants.onlyReadUses(symbol, true)
      ? literal
      : undefined;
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
    const imported = ts.isIdentifier(unwrapped)
      ? constants.read(unwrapped)
      : undefined;
    const valuesArgument = ts.isCallExpression(unwrapped)
      ? unwrapped.arguments[0]
      : undefined;
    const valuesInput =
      !isNil(valuesArgument) &&
      ts.isIdentifier(valuesArgument) &&
      constants.objectValuesCall(valuesArgument)
        ? constants.read(valuesArgument)
        : undefined;
    const literal = ts.isArrayLiteralExpression(unwrapped)
      ? unwrapped
      : !isNil(imported) && ts.isArrayLiteralExpression(imported)
        ? imported
        : ts.isIdentifier(receiver)
          ? receiverLiteral(receiver)
          : undefined;
    const valuesFields =
      !isNil(valuesInput) && ts.isObjectLiteralExpression(valuesInput)
        ? staticObjectFields(valuesInput)
        : undefined;
    const rows =
      literal?.elements ??
      (isNil(valuesFields)
        ? undefined
        : Object.values(Object.fromEntries(valuesFields)));
    const importedLiteral = imported ?? valuesInput;
    const importedFile = isNil(importedLiteral)
      ? undefined
      : context.files.find(
          ({ sourceFile }) => sourceFile === importedLiteral.getSourceFile(),
        )?.path;
    const callback = call.arguments[0];
    if (
      isNil(rows) ||
      rows.length > 16 ||
      (!isNil(importedLiteral) && isNil(importedFile)) ||
      (!isNil(importedLiteral) && !constants.safeArrayMethods()) ||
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
      !keyAttribute.initializer.expression
    )
      return undefined;
    const keyExpression = keyAttribute.initializer.expression;
    const keyProperty =
      ts.isPropertyAccessExpression(keyExpression) &&
      !keyExpression.questionDotToken &&
      ts.isIdentifier(keyExpression.expression)
        ? keyExpression.name.text
        : undefined;
    const keyRoot = ts.isIdentifier(keyExpression)
      ? keyExpression
      : !isNil(keyProperty) && ts.isPropertyAccessExpression(keyExpression)
        ? keyExpression.expression
        : undefined;
    if (isNil(keyRoot)) return undefined;
    const keySymbol = checker.getSymbolAtLocation(keyRoot);
    if (isNil(keySymbol)) return undefined;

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
    for (const row of rows) {
      const bindings = new Map<ts.Symbol, ts.Expression>();
      if (!constants.staticValue(row)) return undefined;
      const value = unwrapExpression(row);
      const fields = ts.isObjectLiteralExpression(value)
        ? staticObjectFields(value)
        : undefined;
      if (ts.isIdentifier(pattern)) {
        if (isNil(keyProperty) ? isNil(part(value)) : isNil(fields))
          return undefined;
        bindings.set(keySymbol, value);
      } else {
        if (isNil(fields) || !isNil(keyProperty)) return undefined;
        for (const [name, symbol] of names) {
          const value = fields.get(name);
          if (isNil(value)) return undefined;
          bindings.set(symbol, value);
        }
      }
      const keyValue = isNil(keyProperty)
        ? bindings.get(keySymbol)
        : fields?.get(keyProperty);
      const key = isNil(keyValue) ? undefined : part(keyValue);
      if (isNil(key)) return undefined;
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
      receiver: !isNil(importedFile)
        ? `@import:${importedFile}`
        : ts.isIdentifier(receiver)
          ? receiver.text
          : '[]',
      operation: isNil(valuesFields) ? ('map' as const) : ('values' as const),
    };
  };
  const read = (call: ts.CallExpression) => {
    if (!calls.has(call)) calls.set(call, prove(call) ?? null);
    return calls.get(call) ?? undefined;
  };

  const isArrayType = (type: ts.Type) => isArrayOrTupleType(checker, type);

  const initializerOf = (input: ts.Expression) => {
    const node = unwrapExpression(input);
    if (!ts.isIdentifier(node)) return node;
    const symbol = checker.getSymbolAtLocation(node);
    const resolved =
      !isNil(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0
        ? checker.getAliasedSymbol(symbol)
        : symbol;
    const declaration = resolved?.valueDeclaration;
    return !isNil(declaration) &&
      ts.isVariableDeclaration(declaration) &&
      !isNil(declaration.initializer)
      ? unwrapExpression(declaration.initializer)
      : node;
  };

  // 固定のリテラルを使う形は、spreadや重複keyなどで証明に失敗しても従来の診断を保つ。
  const isFixedValue = (input: ts.Expression): boolean => {
    const value = unwrapExpression(input);
    if (ts.isOmittedExpression(value)) return true;
    if (ts.isSpreadElement(value))
      return constants.staticValue(initializerOf(value.expression));
    if (ts.isArrayLiteralExpression(value))
      return value.elements.every(isFixedValue);
    if (ts.isObjectLiteralExpression(value))
      return value.properties.every((property) =>
        ts.isPropertyAssignment(property)
          ? isFixedValue(property.initializer)
          : ts.isSpreadAssignment(property) &&
            constants.staticValue(initializerOf(property.expression)),
      );
    return constants.staticValue(value);
  };

  const isFixedInput = (receiver: ts.Expression) => {
    const source = initializerOf(receiver);
    if (ts.isArrayLiteralExpression(source)) return isFixedValue(source);
    if (!ts.isCallExpression(source)) return false;
    const member = source.expression;
    const argument = source.arguments[0];
    if (!ts.isPropertyAccessExpression(member) || isNil(argument)) return false;
    if (
      member.name.text === 'values' &&
      method(member.name, ['ObjectConstructor'])
    )
      return isFixedValue(initializerOf(argument));
    return (
      member.name.text === 'from' &&
      method(member.name, ['ArrayConstructor']) &&
      source.arguments.length === 1 &&
      ts.isObjectLiteralExpression(argument) &&
      argument.properties.length === 1 &&
      argument.properties.some(
        (property) =>
          !isNil(property.name) &&
          ts.isIdentifier(property.name) &&
          property.name.text === 'length',
      )
    );
  };

  // keyの根の変数名を除いたプロパティの道筋を、代表siteの区別に使う。
  const keyPath = (input: ts.Expression): string => {
    const node = unwrapExpression(input);
    if (ts.isPropertyAccessExpression(node))
      return `${keyPath(node.expression)}.${node.name.text}`;
    if (ts.isIdentifier(node)) {
      const declaration = checker.getSymbolAtLocation(node)?.valueDeclaration;
      if (
        !isNil(declaration) &&
        ts.isBindingElement(declaration) &&
        ts.isObjectBindingPattern(declaration.parent)
      ) {
        const property = declaration.propertyName ?? declaration.name;
        if (ts.isIdentifier(property)) return `.${property.text}`;
      }
    }
    return '';
  };

  const proveData = (call: ts.CallExpression) => {
    const member = call.expression;
    const argument = call.arguments[0];
    const callback = isNil(argument) ? undefined : unwrapExpression(argument);
    if (
      !ts.isPropertyAccessExpression(member) ||
      !isDirectMap(member.expression) ||
      call.arguments.length !== 1 ||
      isNil(callback) ||
      !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) ||
      callback.modifiers?.length ||
      (ts.isFunctionExpression(callback) && !isNil(callback.asteriskToken)) ||
      !isArrayType(checker.getTypeAtLocation(member.expression)) ||
      !method(member.name, ['Array', 'ReadonlyArray']) ||
      !constants.safeArrayMethods(call.getSourceFile()) ||
      isFixedInput(member.expression)
    )
      return undefined;
    const keys = new Set<string>();
    const collectKeys = (expression: ts.Expression) => {
      const body = unwrapExpression(expression);
      if (ts.isConditionalExpression(body)) {
        collectKeys(body.whenTrue);
        collectKeys(body.whenFalse);
        return;
      }
      if (
        ts.isBinaryExpression(body) &&
        logicalRenderOperators.has(body.operatorToken.kind)
      ) {
        collectKeys(body.left);
        collectKeys(body.right);
        return;
      }
      const opening = ts.isJsxElement(body) ? body.openingElement : body;
      if (
        !ts.isJsxOpeningElement(opening) &&
        !ts.isJsxSelfClosingElement(opening)
      )
        return;
      for (const attribute of opening.attributes.properties) {
        if (
          ts.isJsxAttribute(attribute) &&
          jsxAttributeName(attribute.name) === 'key' &&
          !isNil(attribute.initializer) &&
          ts.isJsxExpression(attribute.initializer) &&
          !isNil(attribute.initializer.expression)
        ) {
          const path = keyPath(attribute.initializer.expression);
          if (path.length > 0) keys.add(path);
        }
      }
    };
    for (const expression of functionReturns(callback.body))
      collectKeys(expression);
    return { body: callback.body, keyPaths: [...keys].sort() };
  };
  const dataCalls = new WeakMap<
    ts.CallExpression,
    ReturnType<typeof proveData> | null
  >();
  /** データ配列のその場のcallbackを、要素の値を供給せずに1件分読む。 */
  const readData = (call: ts.CallExpression) => {
    if (!dataCalls.has(call)) dataCalls.set(call, proveData(call) ?? null);
    return dataCalls.get(call) ?? undefined;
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
  return { read, readData, passiveFromLength };
};
