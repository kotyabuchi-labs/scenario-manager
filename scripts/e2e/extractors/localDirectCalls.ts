import { isNil } from 'ramda';
import ts from 'typescript';

/** 識別子を含む callee が直接呼び出されている式を返す。 */
export const directCallOf = (callee: ts.Node) => {
  const call = callee.parent;
  return ts.isCallExpression(call) && call.expression === callee
    ? call
    : undefined;
};

/** 対象への参照がすべて同じファイル内の許可された直接呼び出しか調べる。 */
export const collectDirectCalls = (
  source: ts.SourceFile,
  referenceNames: readonly string[],
  isReference: (node: ts.Identifier) => boolean,
  readCall: (node: ts.Identifier) => ts.CallExpression | undefined,
  otherFiles: readonly ts.SourceFile[] = [],
): readonly ts.CallExpression[] | undefined => {
  const calls: ts.CallExpression[] = [];
  const invalidReference = (node: ts.Node): true | undefined => {
    if (
      ts.isIdentifier(node) &&
      referenceNames.includes(node.text) &&
      isReference(node)
    ) {
      if (node.getSourceFile() !== source) return true;
      const call = readCall(node);
      if (isNil(call)) return true;
      calls.push(call);
    }
    return ts.forEachChild(node, invalidReference);
  };
  if (invalidReference(source) || calls.length === 0) return undefined;
  if (otherFiles.some(invalidReference)) return undefined;
  return calls;
};
