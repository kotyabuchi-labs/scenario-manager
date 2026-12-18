import { isNil } from 'ramda';
import ts from 'typescript';

import { isDirectReactHook } from './reactMemoCallbacks';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { ScopedCallback } from './reactMemoCallbacks';

type EffectFunction = ScopedCallback & {
  effect: ts.ArrowFunction | ts.FunctionExpression;
  parent?: EffectFunction;
};

type MemoOwner = (node: ts.Node) => ScopedCallback | undefined;

/**
 * Effect と useCallback の本文で宣言された局所関数を、同じ本文の中（中の無名の関数を含む）からの直接呼出に限って追う。
 */
export const createReactEffectLocals = (
  { checker }: SourceContext,
  index: SourceIndex,
  memoOwner: MemoOwner,
) => {
  const scopes = new WeakMap<ts.Node, EffectFunction | null>();
  const isEffect = (node: ts.Expression) =>
    ts.isCallExpression(node) &&
    !node.questionDotToken &&
    node.arguments.length === 2 &&
    !node.arguments.some(ts.isSpreadElement) &&
    isDirectReactHook(checker, node.expression, 'useEffect');

  const effectRoot = (fn: ts.ArrowFunction): EffectFunction | undefined => {
    const parent = fn.parent;
    if (
      !ts.isCallExpression(parent) ||
      parent.arguments[0] !== fn ||
      !ts.isBlock(fn.body) ||
      !isEffect(parent)
    )
      return undefined;
    const entry = index.enclosingFunction(parent);
    if (
      !entry ||
      !ts.isBlock(entry.node.body) ||
      !ts.isExpressionStatement(parent.parent) ||
      parent.parent.parent !== entry.node.body
    )
      return undefined;
    const effects = entry.node.body.statements.filter(
      (statement) =>
        ts.isExpressionStatement(statement) && isEffect(statement.expression),
    );
    // 1つだけのときは今までのIDを保ち、複数あるときは本文の順番で区別する。
    const suffix =
      effects.length === 1 ? '' : `:${effects.indexOf(parent.parent) + 1}`;
    return {
      id: `${entry.id}/callback:useEffect${suffix}`,
      name: 'useEffect',
      body: fn,
      ownerId: entry.id,
      effect: fn,
    };
  };

  const scope = (
    fn: ts.ArrowFunction | ts.FunctionExpression,
  ): EffectFunction | undefined => {
    if (scopes.has(fn)) return scopes.get(fn) ?? undefined;
    const read = () => {
      if (ts.isArrowFunction(fn)) {
        const effect = effectRoot(fn);
        if (!isNil(effect)) return effect;
      }
      const memo = ts.isBlock(fn.body) ? memoOwner(fn.body) : undefined;
      if (!isNil(memo) && memo.body === fn) return { ...memo, effect: fn };
      const parent = fn.parent;
      if (
        !ts.isArrowFunction(fn) ||
        !ts.isVariableDeclaration(parent) ||
        parent.initializer !== fn ||
        !ts.isIdentifier(parent.name) ||
        !ts.isVariableDeclarationList(parent.parent) ||
        !(parent.parent.flags & ts.NodeFlags.Const) ||
        !ts.isVariableStatement(parent.parent.parent)
      )
        return undefined;
      const block = parent.parent.parent.parent;
      if (
        !ts.isBlock(block) ||
        !(
          ts.isArrowFunction(block.parent) ||
          ts.isFunctionExpression(block.parent)
        )
      )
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
  /** 呼び出しを含む局所関数。根の中の名前の無い関数（Observer や登録した callback）はさかのぼる。 */
  const caller = (node: ts.Node) => {
    for (
      let fn = ts.findAncestor(node.parent, ts.isFunctionLike);
      fn;
      fn = ts.findAncestor(fn.parent, ts.isFunctionLike)
    ) {
      if (!ts.isArrowFunction(fn) && !ts.isFunctionExpression(fn))
        return undefined;
      const found = scope(fn);
      if (found) return found;
      if (!isNil(index.getFunction(fn))) return undefined;
    }
    return undefined;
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
    const from = callee && caller(call);
    return from && callee && from.effect === callee.effect
      ? { caller: from, callee }
      : undefined;
  };
  return { target, owner };
};

export type { EffectFunction };
