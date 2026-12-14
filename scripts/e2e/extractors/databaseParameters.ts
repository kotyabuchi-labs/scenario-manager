import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';

import type { SourceContext } from '../source';
import type { FunctionNode, SourceIndex } from '../sourceIndex';

const identifierParameter = (node: ts.ParameterDeclaration) =>
  ts.isIdentifier(node.name) && !node.dotDotDotToken && !node.initializer;

const directCall = (node: ts.Node): node is ts.CallExpression =>
  ts.isCallExpression(node) &&
  !node.questionDotToken &&
  !node.arguments.some(ts.isSpreadElement);

/** DBクライアントを受ける非公開関数とその全直接呼び出しを、同じmodule内で確認する。 */
export const createDatabaseParameters = (
  { checker }: SourceContext,
  index: SourceIndex,
  isClientMethod: (call: ts.CallExpression) => boolean,
) => {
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
  const isClientRead = (node: ts.Identifier) => {
    const member = node.parent;
    return (
      ts.isPropertyAccessExpression(member) &&
      member.expression === node &&
      !member.questionDotToken &&
      directCall(member.parent) &&
      member.parent.expression === member &&
      isClientMethod(member.parent)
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
    const owner = declaration && index.enclosingFunction(declaration)?.node;
    if (!owner) return false;
    const nested = new Set([...active, symbol]);
    const escapes = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== name &&
        referenceSymbol(node) === symbol
      ) {
        if (isClientRead(node)) return undefined;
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
    const collected: ts.CallExpression[] = [];
    const escapes = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== declaration.name &&
        referenceSymbol(node) === symbol
      ) {
        if (!directCall(node.parent) || node.parent.expression !== node)
          return true;
        collected.push(node.parent);
      }
      return ts.forEachChild(node, escapes);
    };
    const safe = !escapes(fn.getSourceFile()) && collected.length > 0;
    closedCalls.set(fn, safe ? collected : null);
    return safe ? collected : undefined;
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
      const symbol = checker.getSymbolAtLocation(expr);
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
      if (!ts.isParameter(declaration) || !identifierParameter(declaration))
        return false;
      const fn = index.enclosingFunction(declaration)?.node;
      const sites = fn ? callSites(fn) : undefined;
      if (!fn || !sites) return false;
      const position = fn.parameters.indexOf(declaration);
      if (position < 0) return false;
      active.add(symbol);
      try {
        return sites.every((site) => {
          const value = site.arguments[position];
          return value !== undefined && verify(value);
        });
      } finally {
        active.delete(symbol);
      }
    };
    const exprForDeclaration = (node: ts.Declaration) =>
      ts.isParameter(node) || ts.isVariableDeclaration(node)
        ? ts.isIdentifier(node.name)
          ? node.name
          : undefined
        : undefined;
    const expr = unwrapExpression(input);
    if (!ts.isIdentifier(expr)) return false;
    const origin = checker.getSymbolAtLocation(expr)?.valueDeclaration;
    return origin !== undefined && ts.isParameter(origin) && verify(expr);
  };
};
