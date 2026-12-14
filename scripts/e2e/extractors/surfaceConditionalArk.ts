import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';

import type { SourceIndex } from '../sourceIndex';
import type { Opening } from './surfaceAdapters';

/** 同じ関数の直接JSX参照だけを持つ条件付きconstを候補にする。 */
export const createConditionalArkAliasReader = (
  checker: ts.TypeChecker,
  index: SourceIndex,
) => {
  const known = new WeakMap<ts.VariableDeclaration, boolean>();
  return (opening: Opening) => {
    const name = opening.tagName;
    if (!ts.isIdentifier(name)) return undefined;
    const symbol = checker.getSymbolAtLocation(name);
    const declaration = symbol?.valueDeclaration;
    const owner = index.enclosingFunction(opening)?.node;
    if (
      !owner ||
      !symbol ||
      !declaration ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) ||
      !ts.isVariableStatement(declaration.parent.parent) ||
      declaration.parent.parent.parent !== owner.body ||
      !declaration.initializer ||
      declaration.getEnd() > opening.getStart()
    )
      return undefined;
    const initializer = unwrapExpression(declaration.initializer);
    if (!ts.isConditionalExpression(initializer)) return undefined;

    const unsafe = (node: ts.Node): true | undefined => {
      if (ts.isIdentifier(node) && node !== declaration.name) {
        const reference =
          ts.isShorthandPropertyAssignment(node.parent) &&
          node.parent.name === node
            ? checker.getShorthandAssignmentValueSymbol(node.parent)
            : checker.getSymbolAtLocation(node);
        if (reference === symbol) {
          const parent = node.parent;
          if (
            !(
              (ts.isJsxOpeningElement(parent) ||
                ts.isJsxClosingElement(parent) ||
                ts.isJsxSelfClosingElement(parent)) &&
              parent.tagName === node &&
              index.enclosingFunction(node)?.node === owner &&
              node.getStart() >= declaration.getEnd()
            )
          )
            return true;
        }
      }
      return ts.forEachChild(node, unsafe);
    };
    const safe = known.get(declaration) ?? !unsafe(owner.body);
    known.set(declaration, safe);
    return safe ? initializer : undefined;
  };
};
