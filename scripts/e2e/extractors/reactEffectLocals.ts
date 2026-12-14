import ts from 'typescript';

import { isDirectReactHook } from './reactMemoCallbacks';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { ScopedCallback } from './reactMemoCallbacks';

type EffectFunction = ScopedCallback & {
  effect: ts.ArrowFunction;
  parent?: EffectFunction;
};

/** Effectで宣言された局所関数を、そのEffect内の直接呼出に限って追う。 */
export const createReactEffectLocals = (
  { checker }: SourceContext,
  index: SourceIndex,
) => {
  const scopes = new WeakMap<ts.ArrowFunction, EffectFunction | null>();
  const isEffect = (node: ts.Expression) =>
    ts.isCallExpression(node) &&
    !node.questionDotToken &&
    node.arguments.length === 2 &&
    !node.arguments.some(ts.isSpreadElement) &&
    isDirectReactHook(checker, node.expression, 'useEffect');

  const scope = (fn: ts.ArrowFunction): EffectFunction | undefined => {
    if (scopes.has(fn)) return scopes.get(fn) ?? undefined;
    const read = () => {
      const parent = fn.parent;
      if (
        ts.isCallExpression(parent) &&
        parent.arguments[0] === fn &&
        ts.isBlock(fn.body) &&
        isEffect(parent)
      ) {
        const entry = index.enclosingFunction(parent);
        if (
          !entry ||
          !ts.isBlock(entry.node.body) ||
          !ts.isExpressionStatement(parent.parent) ||
          parent.parent.parent !== entry.node.body ||
          entry.node.body.statements.filter(
            (statement) =>
              ts.isExpressionStatement(statement) &&
              isEffect(statement.expression),
          ).length !== 1
        )
          return undefined;
        return {
          id: `${entry.id}/callback:useEffect`,
          name: 'useEffect',
          body: fn,
          ownerId: entry.id,
          effect: fn,
        };
      }
      if (
        !ts.isVariableDeclaration(parent) ||
        parent.initializer !== fn ||
        !ts.isIdentifier(parent.name) ||
        !ts.isVariableDeclarationList(parent.parent) ||
        !(parent.parent.flags & ts.NodeFlags.Const) ||
        !ts.isVariableStatement(parent.parent.parent)
      )
        return undefined;
      const block = parent.parent.parent.parent;
      if (!ts.isBlock(block) || !ts.isArrowFunction(block.parent))
        return undefined;
      const enclosing = scope(block.parent);
      if (!enclosing) return undefined;
      return {
        id: `${enclosing.id}/${encodeURIComponent(parent.name.text)}`,
        name: parent.name.text,
        body: fn,
        ownerId: enclosing.id,
        effect: enclosing.effect,
        parent: enclosing,
      };
    };
    const result = read();
    scopes.set(fn, result ?? null);
    return result;
  };
  const owner = (node: ts.Node) => {
    const fn = ts.findAncestor(node.parent, ts.isFunctionLike);
    return fn && ts.isArrowFunction(fn) ? scope(fn) : undefined;
  };
  const target = (call: ts.CallExpression) => {
    if (call.questionDotToken || !ts.isIdentifier(call.expression))
      return undefined;
    const symbol = checker.getSymbolAtLocation(call.expression);
    const declaration = symbol?.valueDeclaration;
    if (
      symbol?.declarations?.length !== 1 ||
      !declaration ||
      !ts.isVariableDeclaration(declaration) ||
      !declaration.initializer ||
      !ts.isArrowFunction(declaration.initializer) ||
      declaration.getEnd() >= call.getStart()
    )
      return undefined;
    const callee = scope(declaration.initializer);
    const caller = callee && owner(call);
    return caller && callee && caller.effect === callee.effect
      ? { caller, callee }
      : undefined;
  };
  return { target, owner };
};

export type { EffectFunction };
