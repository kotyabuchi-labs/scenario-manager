import { isNil } from 'ramda';
import ts from 'typescript';

import type { SourceContext } from '../source';

/** 名前に加え、標準ライブラリの実宣言を確認する。 */
export const standardMethod = (
  { checker, program }: SourceContext,
  name: ts.Node,
  owners: readonly string[],
) => {
  const declarations = checker.getSymbolAtLocation(name)?.declarations;
  return (
    !isNil(declarations) &&
    declarations.length > 0 &&
    declarations.every(
      (node) =>
        program.isSourceFileDefaultLibrary(node.getSourceFile()) &&
        ts.isMethodSignature(node) &&
        ts.isInterfaceDeclaration(node.parent) &&
        owners.includes(node.parent.name.text),
    )
  );
};

/** 型が配列かタプルか。unionは、どの要素も配列かタプルのときだけ認める。 */
export const isArrayOrTupleType = (
  checker: ts.TypeChecker,
  type: ts.Type,
): boolean =>
  type.isUnion()
    ? type.types.every((member) => isArrayOrTupleType(checker, member))
    : checker.isArrayType(type) || checker.isTupleType(type);
