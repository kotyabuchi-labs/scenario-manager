import { isNil } from 'ramda';
import ts from 'typescript';

import { createMutableBuilderReader } from './databaseMutableBuilder';
import { returnExpressions } from './dependencyProvenance';
import { isWritten } from './writeTargets';

import type { SourceContext } from '../source';
import type { FunctionNode, SourceIndex } from '../sourceIndex';
import type { DependencyProvenance } from './dependencyProvenance';

const MAX_FUNCTION_DEPTH = 4;
const builderClasses = new Set([
  'PostgrestQueryBuilder',
  'PostgrestFilterBuilder',
  'PostgrestTransformBuilder',
]);

/** SDK内の許可されたbuilderクラスの実宣言を照合する。 */
export const isBuilderClass = (node: ts.Node) =>
  ts.isClassDeclaration(node) &&
  !isNil(node.name) &&
  builderClasses.has(node.name.text) &&
  /\/node_modules\/@supabase\/postgrest-js\//u.test(
    node.getSourceFile().fileName.replaceAll('\\', '/'),
  );

const isConst = (declaration: ts.VariableDeclaration) =>
  ts.isVariableDeclarationList(declaration.parent) &&
  (declaration.parent.flags & ts.NodeFlags.Const) !== 0;

const hasEmptyReturn = (node: ts.Node): true | undefined => {
  if (ts.isReturnStatement(node) && isNil(node.expression)) return true;
  if (!ts.isFunctionLike(node)) return ts.forEachChild(node, hasEmptyReturn);
  return undefined;
};

/** DB依存の解決とは独立して、鎖の受け手がSDKのbuilder由来かを証明する。 */
export const createDatabaseBuilderOrigin = (
  context: SourceContext,
  index: SourceIndex,
  provenance: DependencyProvenance,
  isRootMethod: (call: ts.CallExpression) => boolean,
  fluentMethod: (
    call: ts.CallExpression,
  ) => ts.PropertyAccessExpression | undefined,
) => {
  const { checker } = context;
  const isBuilderType = (type: ts.Type) => {
    const declarations = type.getSymbol()?.declarations ?? [];
    return declarations.length > 0 && declarations.every(isBuilderClass);
  };
  // unwrapExpressionはawaitや他の型アサーションも外すため、ここでは使わない。
  const isTransparentWrapper = (expression: ts.Expression) =>
    ts.isParenthesizedExpression(expression) ||
    (ts.isAsExpression(expression) &&
      checker.getTypeAtLocation(expression) ===
        checker.getTypeAtLocation(expression.expression) &&
      isBuilderType(checker.getTypeAtLocation(expression.expression)));

  let written: Set<ts.Declaration> | undefined;
  const isReassigned = (declaration: ts.Declaration) => {
    if (isNil(written)) {
      const targets = new Set<ts.Declaration>();
      const visit = (node: ts.Node) => {
        if (
          (ts.isIdentifier(node) ||
            ts.isPropertyAccessExpression(node) ||
            ts.isShorthandPropertyAssignment(node)) &&
          isWritten(node)
        ) {
          const symbol = index.valueSymbol(
            ts.isPropertyAccessExpression(node) ||
              ts.isShorthandPropertyAssignment(node)
              ? node.name
              : node,
          );
          const origin =
            !isNil(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0
              ? checker.getAliasedSymbol(symbol)
              : symbol;
          for (const target of origin?.declarations ?? []) targets.add(target);
        }
        ts.forEachChild(node, visit);
      };
      for (const { sourceFile } of context.files) visit(sourceFile);
      written = targets;
    }
    return written.has(declaration);
  };
  const declarationsOf = (expression: ts.Expression) =>
    provenance.declarations(
      ts.isPropertyAccessExpression(expression) ? expression.name : expression,
    );
  const declarationOf = (expression: ts.Expression) => {
    const declarations = declarationsOf(expression);
    return declarations.length === 1 ? declarations[0] : undefined;
  };
  const stableFunction = (
    expression: ts.Expression,
    implementation: FunctionNode,
    seen = new Set<ts.Node>(),
  ): boolean => {
    if (ts.isParenthesizedExpression(expression))
      return stableFunction(expression.expression, implementation, seen);
    if (expression === implementation)
      return (
        seen.size > 0 &&
        (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression))
      );
    if (
      !ts.isIdentifier(expression) &&
      !ts.isPropertyAccessExpression(expression)
    )
      return false;
    if (ts.isOptionalChain(expression)) return false;
    const declarations = declarationsOf(expression);
    if (declarations.some(isReassigned)) return false;
    if (
      ts.isFunctionDeclaration(implementation) &&
      declarations.includes(implementation) &&
      declarations.every(ts.isFunctionDeclaration)
    )
      return true;
    const declaration = declarations.length === 1 ? declarations[0] : undefined;
    if (isNil(declaration) || seen.has(declaration)) return false;
    return (
      ts.isVariableDeclaration(declaration) &&
      isConst(declaration) &&
      !isNil(declaration.initializer) &&
      stableFunction(
        declaration.initializer,
        implementation,
        new Set([...seen, declaration]),
      )
    );
  };
  const readMutableBuilder = createMutableBuilderReader(
    context,
    index,
    (call) => !isNil(fluentMethod(call)),
    isTransparentWrapper,
  );
  const prove = (
    expression: ts.Expression,
    depth: number,
    seen: ReadonlySet<ts.Node>,
    assumed?: ts.VariableDeclaration,
  ): boolean => {
    // 初期化子の証明後、同じ束縛への代入の受け手だけは仮定で閉じる。
    if (
      !isNil(assumed) &&
      ts.isIdentifier(expression) &&
      declarationOf(expression) === assumed
    )
      return true;
    // 式の子をたどるだけでは循環しない。代入の再検査でも同じ式を使うため、
    // 循環の検査対象は束縛と関数の宣言に限る。
    if (
      (ts.isParenthesizedExpression(expression) ||
        ts.isAsExpression(expression)) &&
      isTransparentWrapper(expression)
    )
      return prove(expression.expression, depth, seen, assumed);
    if (ts.isIdentifier(expression)) {
      const declaration = declarationOf(expression);
      if (isNil(declaration) || !ts.isVariableDeclaration(declaration))
        return false;
      if (seen.has(declaration) || isNil(declaration.initializer)) return false;
      if (
        declaration.getSourceFile() === expression.getSourceFile() &&
        index.enclosingFunction(declaration)?.node ===
          index.enclosingFunction(expression)?.node &&
        expression.getStart() <= declaration.getEnd()
      )
        return false;
      const bindings = new Set([...seen, declaration]);
      if (isConst(declaration)) {
        return (
          !isReassigned(declaration) &&
          prove(declaration.initializer, depth, bindings)
        );
      }
      return readMutableBuilder(expression, (value, self) =>
        prove(value, depth, bindings, self),
      );
    }
    if (
      !ts.isCallExpression(expression) ||
      ts.isOptionalChain(expression) ||
      expression.arguments.some(ts.isSpreadElement)
    )
      return false;
    const member = fluentMethod(expression);
    if (!isNil(member)) return prove(member.expression, depth, seen, assumed);
    if (
      (ts.isPropertyAccessExpression(expression.expression) ||
        ts.isElementAccessExpression(expression.expression)) &&
      !ts.isOptionalChain(expression.expression) &&
      isRootMethod(expression)
    )
      return true;
    if (depth >= MAX_FUNCTION_DEPTH) return false;
    const fn = index.resolveFunction(expression.expression);
    if (
      isNil(fn) ||
      seen.has(fn.node) ||
      !stableFunction(expression.expression, fn.node) ||
      ('asteriskToken' in fn.node && !isNil(fn.node.asteriskToken)) ||
      (ts.canHaveModifiers(fn.node) &&
        ts
          .getModifiers(fn.node)
          ?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)) ||
      hasEmptyReturn(fn.node.body)
    )
      return false;
    const type = checker.getTypeAtLocation(expression);
    const parts = type.isUnion() ? type.types : [type];
    if (
      parts.some(
        (part) =>
          (part.flags &
            (ts.TypeFlags.Undefined |
              ts.TypeFlags.Void |
              ts.TypeFlags.Null)) !==
          0,
      )
    )
      return false;
    const returns = returnExpressions(fn);
    return (
      returns.length > 0 &&
      returns.every((value) =>
        prove(value, depth + 1, new Set([...seen, fn.node])),
      )
    );
  };

  const chains = new WeakMap<ts.CallExpression, boolean>();
  return (call: ts.CallExpression | ts.NewExpression): boolean => {
    if (!ts.isCallExpression(call)) return false;
    const cached = chains.get(call);
    if (!isNil(cached)) return cached;
    const member = fluentMethod(call);
    const known = !isNil(member) && prove(member.expression, 0, new Set());
    chains.set(call, known);
    return known;
  };
};
