import ts from 'typescript';

import type { SourceContext } from '../source';
import type { FunctionNode, SourceIndex } from '../sourceIndex';

/** 初期化後、同じSDKクエリを自分自身へ戻すだけの局所変数を証明する。 */
export const createMutableBuilderReader = (
  { checker }: SourceContext,
  index: SourceIndex,
  isFluentMethod: (call: ts.CallExpression) => boolean,
  hasKnownTable: (expr: ts.Expression) => boolean,
) => {
  const known = new WeakMap<ts.VariableDeclaration, boolean>();
  const symbolAtUse = (node: ts.Identifier) =>
    ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
      ? checker.getShorthandAssignmentValueSymbol(node.parent)
      : checker.getSymbolAtLocation(node);

  const extension = (base: ts.Node): ts.CallExpression | undefined => {
    let current = base;
    let tail: ts.CallExpression | undefined;
    while (
      ts.isPropertyAccessExpression(current.parent) &&
      current.parent.expression === current &&
      ts.isCallExpression(current.parent.parent) &&
      current.parent.parent.expression === current.parent &&
      isFluentMethod(current.parent.parent)
    ) {
      tail = current.parent.parent;
      current = tail;
    }
    return tail;
  };

  const inspect = (
    body: ts.Block,
    owner: FunctionNode,
    declaration: ts.VariableDeclaration,
    symbol: ts.Symbol,
  ) => {
    const receiver = (node: ts.Expression): ts.Expression => {
      let root = node;
      while (
        ts.isCallExpression(root) &&
        ts.isPropertyAccessExpression(root.expression) &&
        isFluentMethod(root)
      )
        root = root.expression.expression;
      return root;
    };
    const isSameAssignment = (node: ts.Node): node is ts.BinaryExpression => {
      if (
        !ts.isBinaryExpression(node) ||
        node.operatorToken.kind !== ts.SyntaxKind.EqualsToken ||
        !ts.isIdentifier(node.left) ||
        symbolAtUse(node.left) !== symbol ||
        !ts.isExpressionStatement(node.parent) ||
        !ts.isCallExpression(node.right)
      )
        return false;
      const root = receiver(node.right);
      return (
        root !== node.right &&
        ts.isIdentifier(root) &&
        symbolAtUse(root) === symbol
      );
    };
    const isSafeUse = (reference: ts.Identifier) => {
      if (
        reference.getStart() <= declaration.getEnd() ||
        index.enclosingFunction(reference)?.node !== owner
      )
        return false;
      if (
        isSameAssignment(reference.parent) &&
        reference.parent.left === reference
      )
        return true;
      const tail = extension(reference);
      const end = tail ?? reference;
      const use = end.parent;
      if (ts.isAwaitExpression(use) && use.expression === end) return true;
      if (!tail) return false;
      return (
        (isSameAssignment(use) && use.right === tail) ||
        (ts.isReturnStatement(use) && use.expression === tail) ||
        (ts.isExpressionStatement(use) && use.expression === tail)
      );
    };

    const unsafe = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== declaration.name &&
        symbolAtUse(node) === symbol &&
        !isSafeUse(node)
      )
        return true;
      return ts.forEachChild(node, unsafe);
    };
    return !unsafe(body);
  };

  return (reference: ts.Identifier) => {
    const symbol = symbolAtUse(reference);
    const decl = symbol?.valueDeclaration;
    if (
      !symbol ||
      !decl ||
      !ts.isVariableDeclaration(decl) ||
      !ts.isVariableDeclarationList(decl.parent) ||
      !(decl.parent.flags & ts.NodeFlags.Let) ||
      decl.parent.declarations.length !== 1 ||
      !ts.isVariableStatement(decl.parent.parent) ||
      !ts.isBlock(decl.parent.parent.parent) ||
      !decl.initializer ||
      !ts.isCallExpression(decl.initializer)
    )
      return false;
    const body = decl.parent.parent.parent;
    const owner = index.enclosingFunction(decl)?.node;
    if (
      !owner ||
      index.enclosingFunction(reference)?.node !== owner ||
      reference.getStart() <= decl.getEnd() ||
      reference.end > body.end
    )
      return false;
    const previous = known.get(decl);
    if (previous !== undefined) return previous;
    known.set(decl, false);
    if (!hasKnownTable(decl.initializer) || !inspect(body, owner, decl, symbol))
      return false;
    known.set(decl, true);
    return true;
  };
};
