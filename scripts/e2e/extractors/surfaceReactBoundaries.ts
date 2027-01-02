import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { Opening } from './surfaceAdapters';

type ReactExportCheck = (
  expression: ts.Expression,
  name: 'createContext' | 'useContext' | 'Suspense',
) => boolean;

const isJsxTag = (node: ts.Node) =>
  (ts.isJsxOpeningElement(node.parent) ||
    ts.isJsxSelfClosingElement(node.parent) ||
    ts.isJsxClosingElement(node.parent)) &&
  node.parent.tagName === node;

/** 実ReactのContextが書き換えや別用途へ逃げず、Providerとして使われることを確認する。 */
export const createReactContextProviderVerifier = (
  { checker, files }: SourceContext,
  index: SourceIndex,
  isReactExport: ReactExportCheck,
) => {
  const providerIds = new WeakMap<
    ts.SourceFile,
    Map<ts.VariableDeclaration, string>
  >();
  const verified = new Map<ts.Symbol, string | null>();
  const symbols = new WeakMap<ts.Node, ts.Symbol | undefined>();
  const identify = (symbol: ts.Symbol | undefined) =>
    symbol && symbol.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  const symbolAt = (node: ts.Node) => {
    if (!symbols.has(node)) {
      const symbol = ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node);
      symbols.set(node, identify(symbol));
    }
    return symbols.get(node);
  };

  const runtimeSymbolAt = (node: ts.Identifier) => {
    const seen = new Set<ts.Symbol>();
    let symbol = checker.getSymbolAtLocation(node);
    while (symbol && !seen.has(symbol)) {
      if (symbol.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration))
        return undefined;
      if ((symbol.flags & ts.SymbolFlags.Alias) === 0) return symbol;
      seen.add(symbol);
      symbol = checker.getImmediateAliasedSymbol(symbol);
    }
    return undefined;
  };

  const providerId = (declaration: ts.VariableDeclaration) => {
    const source = declaration.getSourceFile();
    const cached = providerIds.get(source);
    if (cached) return cached.get(declaration);
    const ids = new Map<ts.VariableDeclaration, string>();
    const occurrences = new Map<string, number>();
    // 同じ関数内でshadowされた同名の宣言は、行番号ではなく同名の宣言順で区別する。
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        const owner = index.enclosingFunction(node)?.id ?? index.moduleId(node);
        const name = `${owner}:${encodeURIComponent(node.name.text)}`;
        const occurrence = occurrences.get(name) ?? 0;
        occurrences.set(name, occurrence + 1);
        ids.set(node, `package:react#Context.Provider:${name}:${occurrence}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    providerIds.set(source, ids);
    return ids.get(declaration);
  };

  const isSafeReference = (node: ts.Identifier, name: ts.Identifier) => {
    const parent = node.parent;
    if (
      node === name ||
      ts.isImportSpecifier(parent) ||
      ts.isExportSpecifier(parent) ||
      isJsxTag(node)
    )
      return true;
    if (ts.isPropertyAccessExpression(parent))
      return (
        parent.expression === node &&
        parent.name.text === 'Provider' &&
        isJsxTag(parent)
      );
    return (
      ts.isCallExpression(parent) &&
      !parent.questionDotToken &&
      parent.arguments.length === 1 &&
      parent.arguments[0] === node &&
      isReactExport(parent.expression, 'useContext')
    );
  };

  const exposesModule = (
    specifier: ts.Expression | undefined,
    target: ts.Symbol,
  ) => {
    if (!specifier || !ts.isStringLiteralLike(specifier)) return true;
    const module = symbolAt(specifier);
    return (
      module !== undefined &&
      checker
        .getExportsOfModule(module)
        .some((symbol) => identify(symbol) === target)
    );
  };

  const hasOnlyKnownReferences = (target: ts.Symbol, name: ts.Identifier) => {
    const inspect = (node: ts.Node): boolean => {
      if (ts.isIdentifier(node) && symbolAt(node) === target)
        return isSafeReference(node, name);
      if (
        ts.isNamespaceImport(node) &&
        exposesModule(node.parent.parent.moduleSpecifier, target)
      )
        return false;
      if (
        ts.isNamespaceExport(node) &&
        exposesModule(node.parent.moduleSpecifier, target)
      )
        return false;
      if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) &&
            node.expression.text === 'require')) &&
        exposesModule(node.arguments[0], target)
      )
        return false;

      return !ts.forEachChild(node, (child) => !inspect(child) || undefined);
    };
    return files.every(({ sourceFile }) => inspect(sourceFile));
  };

  return ({ tagName, attributes }: Opening) => {
    // React 19 の <Context value> は <Context.Provider value> と同じ描画なので、同じIDにする。
    const contextName =
      ts.isPropertyAccessExpression(tagName) && tagName.name.text === 'Provider'
        ? tagName.expression
        : tagName;
    if (
      !ts.isIdentifier(contextName) ||
      attributes.properties.some(ts.isJsxSpreadAttribute)
    )
      return undefined;
    const symbol = runtimeSymbolAt(contextName);
    if (!symbol) return undefined;
    const cached = verified.get(symbol);
    if (cached !== undefined) return cached ?? undefined;
    const declaration = symbol.valueDeclaration;
    if (
      !declaration ||
      !index.filePath(declaration) ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      (declaration.parent.flags & ts.NodeFlags.Const) === 0 ||
      !ts.isIdentifier(declaration.name) ||
      !declaration.initializer
    ) {
      verified.set(symbol, null);
      return undefined;
    }
    const factory = unwrapExpression(declaration.initializer);
    const isVerified =
      ts.isCallExpression(factory) &&
      !factory.questionDotToken &&
      isReactExport(factory.expression, 'createContext') &&
      hasOnlyKnownReferences(symbol, declaration.name);
    const id = isVerified ? providerId(declaration) : undefined;
    verified.set(symbol, id ?? null);
    return id;
  };
};

/** 名前付きのReact importがJSX以外に流れない場合だけ、Suspenseと認定する。 */
export const createReactSuspenseVerifier = (
  { checker }: SourceContext,
  isReactExport: ReactExportCheck,
) => {
  const verified = new Map<ts.Symbol, boolean>();
  return ({ tagName }: Opening) => {
    if (!ts.isIdentifier(tagName)) return false;
    const symbol = checker.getSymbolAtLocation(tagName);
    if (!symbol) return false;
    const cached = verified.get(symbol);
    if (cached !== undefined) return cached;
    const declaration = symbol.declarations?.[0];
    if (
      symbol.declarations?.length !== 1 ||
      !declaration ||
      !ts.isImportSpecifier(declaration) ||
      !isReactExport(tagName, 'Suspense')
    ) {
      verified.set(symbol, false);
      return false;
    }
    const escapesImport = (node: ts.Node): true | undefined => {
      if (ts.isIdentifier(node) && node !== declaration.name) {
        const reference = ts.isShorthandPropertyAssignment(node.parent)
          ? checker.getShorthandAssignmentValueSymbol(node.parent)
          : checker.getSymbolAtLocation(node);
        if (reference === symbol && !isJsxTag(node)) return true;
      }
      return ts.forEachChild(node, escapesImport);
    };
    const isVerified = !escapesImport(declaration.getSourceFile());
    verified.set(symbol, isVerified);
    return isVerified;
  };
};
