import ts from 'typescript';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

const reactDeclarations = /\/node_modules\/(?:react|@types\/react)\//u;

/** 実Reactの名前付きランタイムimportをCheckerで照合する。 */
export const isDirectReactHook = (
  checker: ts.TypeChecker,
  expression: ts.Expression,
  name: 'useCallback' | 'useEffect',
) => {
  if (!ts.isIdentifier(expression)) return false;
  const symbol = checker.getSymbolAtLocation(expression);
  const local = symbol?.declarations?.at(0);
  if (
    !symbol ||
    !(symbol.flags & ts.SymbolFlags.Alias) ||
    symbol.declarations?.length !== 1 ||
    !local ||
    !ts.isImportSpecifier(local) ||
    local.isTypeOnly ||
    local.parent.parent.isTypeOnly ||
    (local.propertyName ?? local.name).text !== name
  )
    return false;
  const statement = local.parent.parent.parent;
  if (
    !ts.isStringLiteral(statement.moduleSpecifier) ||
    statement.moduleSpecifier.text !== 'react'
  )
    return false;
  const runtime = checker.getAliasedSymbol(symbol);
  const implementation = runtime.valueDeclaration;
  if (
    !implementation ||
    !reactDeclarations.test(
      implementation.getSourceFile().fileName.replaceAll('\\', '/'),
    )
  )
    return false;
  return true;
};

type ScopedCallback = {
  id: string;
  name: string;
  body: ts.ArrowFunction | ts.FunctionExpression;
  ownerId: string;
};

/** 正規ReactのuseCallbackが返す同じソース上の関数だけを追う。 */
export const createReactMemoCallbacks = (
  { checker }: SourceContext,
  index: SourceIndex,
) => {
  const known = new WeakMap<ts.VariableDeclaration, ScopedCallback | null>();
  const fromDeclaration = (declaration: ts.VariableDeclaration) => {
    if (known.has(declaration)) return known.get(declaration) ?? undefined;
    const read = () => {
      const { initializer, name, parent } = declaration;
      if (
        !ts.isIdentifier(name) ||
        !ts.isVariableDeclarationList(parent) ||
        !(parent.flags & ts.NodeFlags.Const) ||
        !initializer ||
        !ts.isCallExpression(initializer) ||
        initializer.questionDotToken ||
        !ts.isIdentifier(initializer.expression) ||
        initializer.arguments.length !== 2 ||
        initializer.arguments.some(ts.isSpreadElement)
      )
        return undefined;
      const body = initializer.arguments[0];
      if (!body || !(ts.isArrowFunction(body) || ts.isFunctionExpression(body)))
        return undefined;
      if (index.getFunction(body)) return undefined;
      if (!isDirectReactHook(checker, initializer.expression, 'useCallback'))
        return undefined;

      const owner = index.enclosingFunction(declaration);
      if (owner?.node.body !== parent.parent.parent) return undefined;
      return {
        id: `${owner.id}/callback:useCallback:${encodeURIComponent(name.text)}`,
        name: name.text,
        body,
        ownerId: owner.id,
      };
    };
    const callback = read();
    known.set(declaration, callback ?? null);
    return callback;
  };
  const target = (call: ts.CallExpression) => {
    if (call.questionDotToken || !ts.isIdentifier(call.expression))
      return undefined;
    const symbol = checker.getSymbolAtLocation(call.expression);
    const declaration = symbol?.valueDeclaration;
    return symbol?.declarations?.length === 1 &&
      declaration &&
      ts.isVariableDeclaration(declaration) &&
      declaration.getEnd() < call.getStart()
      ? fromDeclaration(declaration)
      : undefined;
  };
  const owner = (node: ts.Node) => {
    const fn = ts.findAncestor(node.parent, ts.isFunctionLike);
    if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)))
      return undefined;
    const initializer = fn.parent;
    if (
      !ts.isCallExpression(initializer) ||
      !ts.isVariableDeclaration(initializer.parent) ||
      initializer.parent.initializer !== initializer ||
      initializer.arguments[0] !== fn
    )
      return undefined;
    return fromDeclaration(initializer.parent);
  };
  return { target, owner };
};

export type { ScopedCallback };
