import { isNil } from 'ramda';
import ts from 'typescript';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

type ProveOrigin = (
  expression: ts.Expression,
  assumed?: ts.VariableDeclaration,
) => boolean;

/** 初期化子とすべての代入がSDKクエリ由来で、安全に使われる変数を証明する。 */
export const createMutableBuilderReader = (
  context: SourceContext,
  index: SourceIndex,
  isFluentMethod: (call: ts.CallExpression) => boolean,
  isTransparentWrapper: (expression: ts.Expression) => boolean,
) => {
  const { checker, program } = context;
  const isPromiseAll = (array: ts.ArrayLiteralExpression) => {
    const call = array.parent;
    if (
      !ts.isCallExpression(call) ||
      ts.isOptionalChain(call) ||
      call.arguments.length !== 1 ||
      call.arguments[0] !== array ||
      array.elements.some(ts.isSpreadElement) ||
      !ts.isPropertyAccessExpression(call.expression) ||
      !ts.isIdentifier(call.expression.expression) ||
      call.expression.expression.text !== 'Promise' ||
      call.expression.name.text !== 'all'
    )
      return false;
    const declaration = checker.getResolvedSignature(call)?.declaration;
    const origins =
      checker.getSymbolAtLocation(call.expression.name)?.declarations ?? [];
    const receiver =
      checker.getSymbolAtLocation(call.expression.expression)?.declarations ??
      [];
    const isDefaultLibrary = (node: ts.Node) =>
      program.isSourceFileDefaultLibrary(node.getSourceFile());
    return (
      !isNil(declaration) &&
      isDefaultLibrary(declaration) &&
      origins.length > 0 &&
      origins.every(isDefaultLibrary) &&
      receiver.length > 0 &&
      receiver.every(isDefaultLibrary)
    );
  };
  const extension = (base: ts.Identifier): ts.Expression => {
    let current: ts.Expression = base;
    for (;;) {
      const parent = current.parent;
      if (
        ts.isPropertyAccessExpression(parent) &&
        parent.expression === current &&
        ts.isCallExpression(parent.parent) &&
        parent.parent.expression === parent &&
        isFluentMethod(parent.parent)
      ) {
        current = parent.parent;
      } else if (
        (ts.isParenthesizedExpression(parent) || ts.isAsExpression(parent)) &&
        isTransparentWrapper(parent)
      ) {
        current = parent;
      } else return current;
    }
  };

  return (reference: ts.Identifier, prove: ProveOrigin) => {
    const symbol = index.valueSymbol(reference);
    const declaration = symbol?.valueDeclaration;
    if (
      isNil(symbol) ||
      isNil(declaration) ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      (declaration.parent.flags & ts.NodeFlags.Let) === 0 ||
      !ts.isVariableStatement(declaration.parent.parent) ||
      isNil(declaration.initializer)
    )
      return false;
    const body = declaration.parent.parent.parent;
    if (!ts.isBlock(body) && !ts.isSourceFile(body)) return false;
    const isInSameScope = (node: ts.Node) => {
      for (
        let current: ts.Node | undefined = node;
        !isNil(current);
        current = current.parent
      ) {
        if (current === body) return true;
        if (ts.isFunctionLike(current)) return false;
      }
      return false;
    };
    if (
      !isInSameScope(reference) ||
      reference.getStart() <= declaration.getEnd() ||
      reference.end > body.end ||
      !prove(declaration.initializer)
    )
      return false;
    const isAssignmentToBuilder = (
      node: ts.Node,
    ): node is ts.BinaryExpression =>
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isExpressionStatement(node.parent) &&
      ts.isIdentifier(node.left) &&
      index.valueSymbol(node.left) === symbol;

    const isSafeUse = (useReference: ts.Identifier) => {
      if (
        useReference.getStart() <= declaration.getEnd() ||
        !isInSameScope(useReference)
      )
        return false;
      if (
        isAssignmentToBuilder(useReference.parent) &&
        useReference.parent.left === useReference
      )
        return prove(useReference.parent.right, declaration);
      const end = extension(useReference);
      const use = end.parent;
      return (
        (ts.isAwaitExpression(use) && use.expression === end) ||
        (ts.isReturnStatement(use) && use.expression === end) ||
        (ts.isArrayLiteralExpression(use) && isPromiseAll(use)) ||
        (isAssignmentToBuilder(use) && use.right === end) ||
        (end !== useReference &&
          ts.isExpressionStatement(use) &&
          use.expression === end)
      );
    };
    const unsafe = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== declaration.name &&
        index.valueSymbol(node) === symbol &&
        !isSafeUse(node)
      )
        return true;
      return ts.forEachChild(node, unsafe);
    };
    return !unsafe(body);
  };
};
