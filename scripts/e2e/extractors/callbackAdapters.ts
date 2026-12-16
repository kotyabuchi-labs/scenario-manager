import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { createTrustedCalls, MAX_ALIAS_DEPTH } from './trustedCalls';

import type { InventoryNode } from '../inventorySchema';
import type { SourceContext } from '../source';
import type { FunctionRecord, SourceIndex } from '../sourceIndex';

/** 正規importとCheckerの実宣言が両方一致する限定adapterだけを認定する。 */
export const createCallbackAdapters = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const { checker, program } = context;
  const {
    alias,
    bindingInfo,
    callKind,
    declarations,
    hasPropertyWrite,
    importOrigin,
    isPureConstruction,
    isQueryConstruction,
    isReassigned,
    rawDeclaration,
    sole,
    staticName,
    trustedKind,
  } = createTrustedCalls(context, index, { surface: true });
  const isTypeOnlyReference = (value: ts.Expression) => {
    const symbols = ts.isPropertyAccessExpression(value)
      ? [
          checker.getSymbolAtLocation(value.expression),
          checker.getSymbolAtLocation(value.name),
        ]
      : [checker.getSymbolAtLocation(value)];
    for (let symbol of symbols) {
      const seen = new Set<ts.Symbol>();
      while (!isNil(symbol) && !seen.has(symbol)) {
        seen.add(symbol);
        if (symbol.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration))
          return true;
        symbol =
          (symbol.flags & ts.SymbolFlags.Alias) !== 0
            ? checker.getImmediateAliasedSymbol(symbol)
            : undefined;
      }
    }
    return false;
  };
  const actionTarget = (
    value: ts.Expression,
    fn: FunctionRecord,
    ids: readonly string[],
    nodes: ReadonlyMap<string, InventoryNode>,
  ) => {
    const matching = (path: string | undefined, name: string | undefined) =>
      sole(
        ids.filter((id) => {
          const node = nodes.get(id);
          return (
            !isNil(node) && node.source.file === path && node.symbol === name
          );
        }),
      );
    const imported = importOrigin(value);
    if (!isNil(imported)) {
      let moduleSymbol = imported.moduleSymbol;
      let exportName = imported.exportName;
      const seen = new Set<ts.Symbol>();
      for (let depth = 0; depth < MAX_ALIAS_DEPTH && moduleSymbol; depth++) {
        if (seen.has(moduleSymbol)) return undefined;
        seen.add(moduleSymbol);
        const source = moduleSymbol.declarations?.find(ts.isSourceFile);
        const target = matching(source && index.filePath(source), exportName);
        if (!isNil(target)) return target;
        const member = checker
          .getExportsOfModule(moduleSymbol)
          .find(({ name }) => name === exportName);
        const exported = member?.declarations?.find(ts.isExportSpecifier);
        const declaration = exported?.parent.parent;
        if (
          isNil(exported) ||
          isNil(declaration) ||
          !ts.isExportDeclaration(declaration) ||
          isNil(declaration.moduleSpecifier) ||
          !ts.isStringLiteral(declaration.moduleSpecifier)
        )
          break;
        moduleSymbol = checker.getSymbolAtLocation(declaration.moduleSpecifier);
        exportName = (exported.propertyName ?? exported.name).text;
      }
      return undefined;
    }
    return sole(ids) ?? matching(fn.source.file, fn.name);
  };
  const bindReceiver = (call: ts.CallExpression) => {
    const callee = unwrapExpression(call.expression);
    if (
      call.questionDotToken ||
      !ts.isPropertyAccessExpression(callee) ||
      callee.questionDotToken ||
      callee.name.text !== 'bind' ||
      call.arguments[0]?.kind !== ts.SyntaxKind.NullKeyword ||
      call.arguments.some(ts.isSpreadElement) ||
      hasPropertyWrite(callee.expression, 'bind')
    )
      return undefined;
    const origins = declarations(callee.name);
    if (
      !origins.length ||
      !origins.every(
        (node) =>
          ts.isMethodSignature(node) &&
          ts.isInterfaceDeclaration(node.parent) &&
          ['Function', 'CallableFunction'].includes(node.parent.name.text) &&
          program.isSourceFileDefaultLibrary(node.getSourceFile()),
      )
    )
      return undefined;
    return callee.expression;
  };
  const propName = (value: ts.Expression) => {
    if (ts.isPropertyAccessExpression(value)) return value.name.text;
    const binding = rawDeclaration(value);
    return !isNil(binding) && ts.isBindingElement(binding)
      ? staticName(binding.propertyName ?? binding.name)
      : undefined;
  };
  return {
    alias,
    actionTarget,
    callKind,
    isPureConstruction,
    isQueryConstruction,
    isDirectFormHandleSubmit: (value: ts.Expression) =>
      ts.isIdentifier(value) &&
      !isNil(bindingInfo(value)) &&
      !isReassigned(value) &&
      callKind(value) === 'rhf',
    bindReceiver,
    propName,
    isReassigned,
    isTypeOnlyReference,
    trustedKind,
  };
};
