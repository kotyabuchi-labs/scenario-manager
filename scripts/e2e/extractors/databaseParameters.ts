import { isNil } from 'ramda';
import ts from 'typescript';

import { isFunction, singleReturn } from '../sourceIndex';
import { unwrapExpression } from './dependencyProvenance';
import { collectDirectCalls, directCallOf } from './localDirectCalls';
import {
  collectProgramNameCalls,
  createProgramParameterCallers,
  skipParentheses,
} from './localParameterCallers';

import type { SourceContext } from '../source';
import type { FunctionNode, SourceIndex } from '../sourceIndex';
import type { createFactoryReturnMember } from './factoryReturnMember';
import type { createReactCacheReader } from './reactCache';

/** 戻り値のメンバーと react の cache を読む補助。dependencies と同じものを共有する。 */
export type DatabaseReaders = {
  factoryReturns: ReturnType<typeof createFactoryReturnMember>;
  reactCache: ReturnType<typeof createReactCacheReader>;
};

const identifierParameter = (node: ts.ParameterDeclaration) =>
  ts.isIdentifier(node.name) && !node.dotDotDotToken && !node.initializer;

/** 索引に登録していないその場の関数も含めて、宣言にいちばん近い関数。 */
const nearestFunction = (node: ts.Node) => {
  for (let current = node.parent; !isNil(current); current = current.parent)
    if (isFunction(current)) return current;
  return undefined;
};

const directCall = (node: ts.Node): node is ts.CallExpression =>
  ts.isCallExpression(node) &&
  !node.questionDotToken &&
  !node.arguments.some(ts.isSpreadElement);

/**
 * DBクライアントを受ける関数とその全直接呼び出しを確認する。
 * 非公開の関数は同じmodule内で、exportした関数はprogram全体の呼び出し元で確かめる。
 */
export const createDatabaseParameters = (
  context: SourceContext,
  index: SourceIndex,
  isClientMethod: (call: ts.CallExpression) => boolean,
  isAuthMethod: (call: ts.CallExpression) => boolean,
  { factoryReturns, reactCache }: DatabaseReaders,
) => {
  const { checker } = context;
  const programCallers = createProgramParameterCallers(context, index);
  const readOnly = new WeakMap<ts.Symbol, boolean>();
  const closedCalls = new WeakMap<
    FunctionNode,
    readonly ts.CallExpression[] | null
  >();
  const referenceSymbol = (node: ts.Identifier) => {
    const parent = node.parent;
    if (ts.isShorthandPropertyAssignment(parent))
      return checker.getShorthandAssignmentValueSymbol(parent);
    if (ts.isExportSpecifier(parent))
      return checker.getExportSpecifierLocalTargetSymbol(parent);
    return checker.getSymbolAtLocation(node);
  };
  /** `client.<m>(…)` の直接の呼び出しなら、その呼び出しを返す。 */
  const memberCall = (node: ts.Expression) => {
    const member = node.parent;
    return ts.isPropertyAccessExpression(member) &&
      member.expression === node &&
      !member.questionDotToken &&
      directCall(member.parent) &&
      member.parent.expression === member
      ? member.parent
      : undefined;
  };
  /** `client.auth` を取り出さずに、そのまま認証のメソッドを呼ぶ形か。 */
  const isAuthRead = (node: ts.Identifier) => {
    const auth = node.parent;
    if (
      !ts.isPropertyAccessExpression(auth) ||
      auth.expression !== node ||
      auth.questionDotToken ||
      auth.name.text !== 'auth'
    )
      return false;
    const call = memberCall(auth);
    return call !== undefined && isAuthMethod(call);
  };
  const isClientRead = (node: ts.Identifier) => {
    const call = memberCall(node);
    return (call !== undefined && isClientMethod(call)) || isAuthRead(node);
  };
  /**
   * `const X = cache(owner)` の owner の単一の return の object literal のメンバーとして返し、
   * X の全呼び出し元が const の分割代入で受け、受けた client を読むだけなら許す。
   */
  const isCachedReturn = (
    node: ts.Identifier,
    owner: FunctionNode,
    active: Set<ts.Symbol>,
  ) => {
    const member = node.parent;
    const key = ts.isShorthandPropertyAssignment(member)
      ? member.name.text
      : ts.isPropertyAssignment(member) &&
          member.initializer === node &&
          (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name))
        ? member.name.text
        : undefined;
    const literal = member.parent;
    const returned = singleReturn(owner.body);
    // owner を包む `cache(owner)` の呼び出しと、それを受ける const の宣言。
    let wrapper: ts.Node = owner;
    while (ts.isParenthesizedExpression(wrapper.parent))
      wrapper = wrapper.parent;
    const wrapperCall = wrapper.parent;
    const declaration = ts.isCallExpression(wrapperCall)
      ? wrapperCall.parent
      : undefined;
    if (
      isNil(key) ||
      isNil(declaration) ||
      !ts.isObjectLiteralExpression(literal) ||
      isNil(returned) ||
      skipParentheses(returned) !== literal ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isIdentifier(declaration.name) ||
      reactCache.read(declaration.name)?.fn !== owner
    )
      return false;
    const calls = collectProgramNameCalls(context, declaration.name);
    return (
      !isNil(calls) &&
      calls.every((call) => {
        let value: ts.Node = call;
        while (
          ts.isParenthesizedExpression(value.parent) ||
          ts.isAwaitExpression(value.parent)
        )
          value = value.parent;
        const consumer = value.parent;
        if (
          !ts.isVariableDeclaration(consumer) ||
          consumer.initializer !== value ||
          !ts.isObjectBindingPattern(consumer.name) ||
          !ts.isVariableDeclarationList(consumer.parent) ||
          (consumer.parent.flags & ts.NodeFlags.Const) === 0 ||
          consumer.name.elements.some((element) => element.dotDotDotToken)
        )
          return false;
        return consumer.name.elements.every((element) => {
          const property = element.propertyName ?? element.name;
          const name =
            ts.isIdentifier(property) || ts.isStringLiteral(property)
              ? property.text
              : undefined;
          if (name !== key) return !isNil(name);
          return (
            ts.isIdentifier(element.name) &&
            isNil(element.initializer) &&
            canOnlyUseClient(element.name, active)
          );
        });
      })
    );
  };
  const canOnlyUseClient = (
    name: ts.Identifier,
    active = new Set<ts.Symbol>(),
  ): boolean => {
    const symbol = checker.getSymbolAtLocation(name);
    if (!symbol || active.has(symbol)) return false;
    const cached = readOnly.get(symbol);
    if (cached !== undefined) return cached;
    const declaration = symbol.valueDeclaration;
    const owner = declaration && nearestFunction(declaration);
    if (!owner) return false;
    const nested = new Set([...active, symbol]);
    const escapes = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== name &&
        referenceSymbol(node) === symbol
      ) {
        if (isClientRead(node) || isCachedReturn(node, owner, nested))
          return undefined;
        const parent = node.parent;
        if (directCall(parent) && ts.isIdentifier(parent.expression)) {
          const callee = index.resolveFunction(parent.expression)?.node;
          const at = parent.arguments.indexOf(node);
          const target = at >= 0 ? callee?.parameters[at] : undefined;
          if (
            target &&
            identifierParameter(target) &&
            ts.isIdentifier(target.name) &&
            canOnlyUseClient(target.name, nested)
          )
            return undefined;
        }
        return true;
      }
      return ts.forEachChild(node, escapes);
    };
    const safe = !escapes(owner.body);
    readOnly.set(symbol, safe);
    return safe;
  };
  const callSites = (fn: FunctionNode) => {
    if (closedCalls.has(fn)) return closedCalls.get(fn) ?? undefined;
    const declaration = fn.parent;
    if (
      !ts.isArrowFunction(fn) ||
      !ts.isVariableDeclaration(declaration) ||
      declaration.initializer !== fn ||
      !ts.isIdentifier(declaration.name) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) ||
      !ts.isVariableStatement(declaration.parent.parent) ||
      declaration.parent.parent.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
      ) ||
      !ts.isSourceFile(declaration.parent.parent.parent)
    ) {
      closedCalls.set(fn, null);
      return undefined;
    }
    const symbol = checker.getSymbolAtLocation(declaration.name);
    if (!symbol) return undefined;
    const collected = collectDirectCalls(
      fn.getSourceFile(),
      [declaration.name.text],
      (node) => node !== declaration.name && referenceSymbol(node) === symbol,
      (node) => {
        const call = directCallOf(node);
        return call && directCall(call) ? call : undefined;
      },
    );
    closedCalls.set(fn, collected ?? null);
    return collected;
  };
  return (
    input: ts.Expression,
    verifyFactory: (expression: ts.Expression) => boolean,
  ) => {
    const active = new Set<ts.Symbol>();
    const verify = (node: ts.Expression): boolean => {
      const expr = unwrapExpression(node);
      if (ts.isCallExpression(expr) || ts.isNewExpression(expr))
        return verifyFactory(expr);
      if (!ts.isIdentifier(expr)) return false;
      const symbol = referenceSymbol(expr);
      const declaration = symbol?.valueDeclaration;
      const name = declaration && exprForDeclaration(declaration);
      if (
        !symbol ||
        !declaration ||
        !name ||
        active.has(symbol) ||
        !canOnlyUseClient(name)
      )
        return false;
      if (
        ts.isVariableDeclaration(declaration) &&
        ts.isVariableDeclarationList(declaration.parent) &&
        declaration.parent.flags & ts.NodeFlags.Const &&
        declaration.initializer &&
        declaration.getEnd() < expr.getStart()
      ) {
        const origin = unwrapExpression(declaration.initializer);
        return (
          (ts.isCallExpression(origin) || ts.isNewExpression(origin)) &&
          verifyFactory(origin)
        );
      }
      if (ts.isBindingElement(declaration)) {
        // 分割代入で受けた戻り値のメンバーは、返した側の式を確かめる。
        const member = factoryReturns.read(expr)?.expression;
        if (isNil(member)) return false;
        active.add(symbol);
        try {
          return verify(member);
        } finally {
          active.delete(symbol);
        }
      }
      if (!ts.isParameter(declaration) || !identifierParameter(declaration))
        return false;
      const fn = index.enclosingFunction(declaration)?.node;
      if (!fn) return false;
      const position = fn.parameters.indexOf(declaration);
      if (position < 0) return false;
      const sites = callSites(fn);
      // 同じmodule内で閉じていなければ、program全体の呼び出し元が渡した式を使う。
      const values = sites
        ? sites.map((site) => site.arguments[position])
        : programCallers.boundArgumentsForParameter(declaration);
      if (!values) return false;
      active.add(symbol);
      try {
        return values.every((value) => value !== undefined && verify(value));
      } finally {
        active.delete(symbol);
      }
    };
    const exprForDeclaration = (node: ts.Declaration) =>
      ts.isParameter(node) ||
      ts.isVariableDeclaration(node) ||
      ts.isBindingElement(node)
        ? ts.isIdentifier(node.name)
          ? node.name
          : undefined
        : undefined;
    const expr = unwrapExpression(input);
    if (!ts.isIdentifier(expr)) return false;
    const origin = checker.getSymbolAtLocation(expr)?.valueDeclaration;
    return (
      origin !== undefined &&
      (ts.isParameter(origin) || ts.isBindingElement(origin)) &&
      verify(expr)
    );
  };
};
