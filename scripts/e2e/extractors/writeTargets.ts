import ts from 'typescript';

/** 通常の代入と複合代入を判定する。 */
export const isAssignment = (node: ts.BinaryExpression) =>
  node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
  node.operatorToken.kind <= ts.SyntaxKind.LastAssignment;

/** 分割代入や括弧の内側も含め、代入先として使われているかを調べる。 */
export const isWritten = (value: ts.Node) => {
  let target: ts.Node = value;
  for (;;) {
    const { parent } = target;
    if (ts.isBinaryExpression(parent))
      return parent.left === target && isAssignment(parent);
    if (ts.isPrefixUnaryExpression(parent))
      return (
        parent.operator === ts.SyntaxKind.PlusPlusToken ||
        parent.operator === ts.SyntaxKind.MinusMinusToken
      );
    if (ts.isPostfixUnaryExpression(parent) || ts.isDeleteExpression(parent))
      return true;
    if (ts.isForInStatement(parent) || ts.isForOfStatement(parent))
      return parent.initializer === target;
    if (
      ts.isParenthesizedExpression(parent) ||
      ts.isNonNullExpression(parent) ||
      ts.isAsExpression(parent) ||
      ts.isTypeAssertionExpression(parent) ||
      ts.isArrayLiteralExpression(parent) ||
      ts.isObjectLiteralExpression(parent) ||
      ts.isSpreadElement(parent) ||
      ts.isSpreadAssignment(parent) ||
      (ts.isPropertyAssignment(parent) && parent.initializer === target)
    ) {
      target = parent;
    } else return false;
  }
};
