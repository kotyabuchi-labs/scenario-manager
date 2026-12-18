import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import {
  collectProgramValueReferences,
  isProgramValueWritten,
  skipParentheses,
  typeOnlyAlias,
} from './localParameterCallers';
import { standardMethod } from './standardLibrary';

import type { SourceContext } from '../source';
import type { FunctionRecord, SourceIndex } from '../sourceIndex';

type InlineFunction = ts.ArrowFunction | ts.FunctionExpression;

/** 呼び出し先を、登録済みの関数か、その場で書いた関数で表す。 */
type ValueCallTarget =
  | { kind: 'function'; record: FunctionRecord }
  | { kind: 'inline'; body: InlineFunction };

const sole = <T>(values: readonly T[] | undefined) =>
  values?.length === 1 ? values[0] : undefined;

const isInline = (node: ts.Node): node is InlineFunction =>
  ts.isArrowFunction(node) || ts.isFunctionExpression(node);

const isConstDeclaration = (
  node: ts.Node | undefined,
): node is ts.VariableDeclaration =>
  !isNil(node) &&
  ts.isVariableDeclaration(node) &&
  ts.isVariableDeclarationList(node.parent) &&
  (node.parent.flags & ts.NodeFlags.Const) !== 0;

const propertyKey = (name: ts.PropertyName | ts.BindingName) =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : undefined;

/** 関数自身の return 文（入れ子の関数の中を除く）。 */
const ownReturns = (body: ts.Block) => {
  const returns: ts.ReturnStatement[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) return;
    if (ts.isReturnStatement(node)) returns.push(node);
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(body, visit);
  return returns;
};

/**
 * 値の出どころが静的に1つに決まる呼び出し先を読む。
 * const object のメソッド、関数の `.bind`、動的 import から取り出した関数、関数が返した関数。
 */
export const createValueCallTargets = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const { checker } = context;
  const isWritten = (symbol: ts.Symbol) =>
    typeOnlyAlias(checker, symbol) || isProgramValueWritten(context, symbol);
  const origin = (symbol: ts.Symbol) =>
    (symbol.flags & ts.SymbolFlags.Alias) !== 0
      ? checker.getAliasedSymbol(symbol)
      : symbol;

  /** 書き換えの無い名前が指す、同じプロジェクトの関数。 */
  const functionOf = (input: ts.Expression): FunctionRecord | undefined => {
    const value = unwrapExpression(input);
    if (!ts.isIdentifier(value)) return undefined;
    const symbol = index.valueSymbol(value);
    if (isNil(symbol) || isWritten(symbol)) return undefined;
    const record = index.resolveSymbol(symbol);
    if (
      isNil(record) ||
      ts.isConstructorDeclaration(record.node) ||
      isNil(index.filePath(record.node))
    )
      return undefined;
    if (ts.isFunctionDeclaration(record.node) && !isNil(record.node.name)) {
      const declared = checker.getSymbolAtLocation(record.node.name);
      if (!isNil(declared) && isWritten(declared)) return undefined;
    }
    return record;
  };

  /**
   * object の参照がすべて `X.name` の読み取りか。関数に渡す・添字で書く・別名に入れると、
   * 代入の形を見ずにメンバーを書き換えうる。
   */
  const onlyMemberAccess = (symbol: ts.Symbol) =>
    collectProgramValueReferences(context, symbol)?.every(
      (reference) =>
        ts.isPropertyAccessExpression(reference.parent) &&
        reference.parent.expression === reference,
    ) ?? false;

  /** `X.name(...)` の X が、書き換えの無い同じプロジェクトの const object literal のとき、そのメンバーの関数。 */
  const objectMethod = (input: ts.Expression): FunctionRecord | undefined => {
    const callee = unwrapExpression(input);
    if (
      !ts.isPropertyAccessExpression(callee) ||
      !isNil(callee.questionDotToken)
    )
      return undefined;
    const receiver = unwrapExpression(callee.expression);
    if (!ts.isIdentifier(receiver)) return undefined;
    const symbol = index.valueSymbol(receiver);
    if (isNil(symbol) || isWritten(symbol) || !onlyMemberAccess(symbol))
      return undefined;
    const declaration = sole(origin(symbol).declarations);
    if (
      !isConstDeclaration(declaration) ||
      isNil(declaration.initializer) ||
      isNil(index.filePath(declaration))
    )
      return undefined;
    const object = unwrapExpression(declaration.initializer);
    if (!ts.isObjectLiteralExpression(object)) return undefined;
    const name = callee.name.text;
    // spread や計算したキーがあると、同じ名前のメンバーを上書きしうる。
    if (
      object.properties.some(
        (property) =>
          ts.isSpreadAssignment(property) ||
          isNil(property.name) ||
          isNil(propertyKey(property.name)),
      )
    )
      return undefined;
    const member = sole(
      object.properties.filter(
        (property) =>
          !isNil(property.name) && propertyKey(property.name) === name,
      ),
    );
    if (isNil(member)) return undefined;
    for (const reference of [
      checker.getSymbolAtLocation(callee.name),
      isNil(member.name) ? undefined : checker.getSymbolAtLocation(member.name),
    ])
      if (!isNil(reference) && isWritten(reference)) return undefined;
    if (ts.isMethodDeclaration(member)) return index.getFunction(member);
    if (!ts.isPropertyAssignment(member)) return undefined;
    const value = unwrapExpression(member.initializer);
    return isInline(value) ? index.getFunction(value) : functionOf(value);
  };

  /**
   * 標準 lib の `f.bind(...)` の f。
   * 辺の行き先（元の関数）だけを決めるので、UI の `bindReceiver` と違って this の値は問わない。
   */
  const boundFunction = (input: ts.Expression): FunctionRecord | undefined => {
    const call = unwrapExpression(input);
    if (!ts.isCallExpression(call) || !isNil(call.questionDotToken))
      return undefined;
    const callee = unwrapExpression(call.expression);
    if (
      !ts.isPropertyAccessExpression(callee) ||
      !isNil(callee.questionDotToken) ||
      callee.name.text !== 'bind' ||
      !standardMethod(context, callee.name, ['Function', 'CallableFunction'])
    )
      return undefined;
    return functionOf(callee.expression);
  };

  /** const の名前の初期化子。 */
  const constInitializer = (value: ts.Identifier) => {
    const symbol = index.valueSymbol(value);
    if (isNil(symbol) || isWritten(symbol)) return undefined;
    const declaration = sole(symbol.declarations);
    // 位置で前後を比べられるのは、宣言と使う場所が同じファイルのときだけ。
    return isConstDeclaration(declaration) &&
      ts.isIdentifier(declaration.name) &&
      declaration.getSourceFile() === value.getSourceFile() &&
      declaration.getEnd() <= value.getStart()
      ? declaration.initializer
      : undefined;
  };

  /** `const { f } = await import('literal')` の f が指す export 先の関数。 */
  const dynamicImportFunction = (
    value: ts.Identifier,
  ): FunctionRecord | undefined => {
    const symbol = index.valueSymbol(value);
    if (isNil(symbol) || isWritten(symbol)) return undefined;
    const binding = sole(symbol.declarations);
    if (
      isNil(binding) ||
      !ts.isBindingElement(binding) ||
      !isNil(binding.initializer) ||
      !isNil(binding.dotDotDotToken) ||
      !ts.isObjectBindingPattern(binding.parent) ||
      !isConstDeclaration(binding.parent.parent) ||
      isNil(binding.parent.parent.initializer)
    )
      return undefined;
    const awaited = ts.skipPartiallyEmittedExpressions(
      skipParentheses(binding.parent.parent.initializer),
    );
    const call = ts.isAwaitExpression(awaited)
      ? unwrapExpression(awaited.expression)
      : undefined;
    const specifier = call && ts.isCallExpression(call) && call.arguments[0];
    if (
      isNil(call) ||
      !ts.isCallExpression(call) ||
      call.expression.kind !== ts.SyntaxKind.ImportKeyword ||
      !specifier ||
      !ts.isStringLiteralLike(specifier)
    )
      return undefined;
    const key = propertyKey(binding.propertyName ?? binding.name);
    if (isNil(key)) return undefined;
    // import() の結果は module の名前空間の型なので、そのプロパティが export のシンボルになる。
    const exported = checker.getTypeAtLocation(awaited).getProperty(key);
    if (
      isNil(exported) ||
      isWritten(origin(exported)) ||
      !origin(exported).declarations?.every(
        (declaration) => !isNil(index.filePath(declaration)),
      )
    )
      return undefined;
    const record = index.resolveSymbol(exported);
    return isNil(record) || ts.isConstructorDeclaration(record.node)
      ? undefined
      : record;
  };

  /** return が1つで、それが関数式の関数を呼んだ結果。 */
  const returnedFunction = (
    initializer: ts.Expression,
  ): ValueCallTarget | undefined => {
    const call = unwrapExpression(initializer);
    if (!ts.isCallExpression(call) || !isNil(call.questionDotToken))
      return undefined;
    const factory = functionOf(call.expression);
    const node = factory?.node;
    if (
      isNil(node) ||
      ts.isConstructorDeclaration(node) ||
      isNil(node.body) ||
      ('asteriskToken' in node && !isNil(node.asteriskToken)) ||
      ts
        .getModifiers(node as ts.HasModifiers)
        ?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)
    )
      return undefined;
    const returned = ts.isBlock(node.body)
      ? sole(ownReturns(node.body))?.expression
      : node.body;
    if (isNil(returned)) return undefined;
    const value = unwrapExpression(returned);
    if (!isInline(value)) return undefined;
    const registered = index.getFunction(value);
    return isNil(registered)
      ? { kind: 'inline', body: value }
      : { kind: 'function', record: registered };
  };

  /** 呼び出しの callee から、静的に1つに決まる呼び出し先を返す。 */
  const callTarget = (call: ts.CallExpression): ValueCallTarget | undefined => {
    if (!isNil(call.questionDotToken)) return undefined;
    const method = objectMethod(call.expression);
    if (!isNil(method)) return { kind: 'function', record: method };
    const callee = unwrapExpression(call.expression);
    if (!ts.isIdentifier(callee)) return undefined;
    const imported = dynamicImportFunction(callee);
    if (!isNil(imported)) return { kind: 'function', record: imported };
    const initializer = constInitializer(callee);
    if (isNil(initializer)) return undefined;
    const bound = boundFunction(initializer);
    if (!isNil(bound)) return { kind: 'function', record: bound };
    return returnedFunction(initializer);
  };

  /** `f.bind(...)` か、それを入れた const の名前が束ねた f。 */
  const boundValue = (input: ts.Expression): FunctionRecord | undefined => {
    const direct = boundFunction(input);
    if (!isNil(direct)) return direct;
    const value = unwrapExpression(input);
    if (!ts.isIdentifier(value)) return undefined;
    const initializer = constInitializer(value);
    return isNil(initializer) ? undefined : boundFunction(initializer);
  };

  return { boundFunction, boundValue, callTarget };
};
