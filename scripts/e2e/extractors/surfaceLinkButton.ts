import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { jsxAttributeName } from './surfaceLocator';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { Opening } from './surfaceAdapters';

export const LINK_BUTTON_PATH =
  'src/components/elements/link-button/LinkButton.tsx';
const BUTTON_RECIPE_PATH = 'styled-system/recipes/button.d.ts';

const isTopLevelConst = (node: ts.VariableDeclaration) =>
  ts.isVariableDeclarationList(node.parent) &&
  (node.parent.flags & ts.NodeFlags.Const) !== 0 &&
  ts.isVariableStatement(node.parent.parent) &&
  ts.isSourceFile(node.parent.parent.parent);

/** LinkButtonの既知の転送だけを認め、任意のstyled componentには適用しない。 */
export const createLinkButtonVerifier = (
  { checker, root, manifest }: SourceContext,
  index: SourceIndex,
  isStyledFactory: (expression: ts.Expression) => boolean,
  isNextLink: (expression: ts.Expression) => boolean,
) => {
  const verified = new WeakMap<ts.VariableDeclaration, boolean>();
  const runtimeTarget = (node: ts.Node) => {
    let symbol = checker.getSymbolAtLocation(node);
    const seen = new Set<ts.Symbol>();
    while (!isNil(symbol) && !seen.has(symbol)) {
      if (symbol.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration))
        return undefined;
      if ((symbol.flags & ts.SymbolFlags.Alias) === 0) return symbol;
      seen.add(symbol);
      symbol = checker.getImmediateAliasedSymbol(symbol);
    }
    return undefined;
  };
  const isReference = (expression: ts.Expression, binding: ts.Identifier) => {
    const target = checker.getSymbolAtLocation(binding);
    return (
      !isNil(target) &&
      checker.getSymbolAtLocation(unwrapExpression(expression)) === target
    );
  };

  const knownShape = (declaration: ts.VariableDeclaration) => {
    const fn = declaration.initializer;
    if (isNil(fn) || !ts.isArrowFunction(fn) || fn.parameters.length !== 1)
      return false;
    const parameter = fn.parameters[0];
    if (
      isNil(parameter) ||
      !isNil(parameter.initializer) ||
      !ts.isObjectBindingPattern(parameter.name) ||
      parameter.name.elements.length !== 2
    )
      return false;
    const [href, rest] = parameter.name.elements;
    if (
      isNil(href) ||
      isNil(rest) ||
      !ts.isIdentifier(href.name) ||
      !ts.isIdentifier(href.propertyName ?? href.name) ||
      (href.propertyName ?? href.name).getText() !== 'href' ||
      !isNil(href.initializer) ||
      !isNil(href.dotDotDotToken) ||
      !ts.isIdentifier(rest.name) ||
      isNil(rest.dotDotDotToken)
    )
      return false;

    const statement = ts.isBlock(fn.body) ? fn.body.statements[0] : undefined;
    const returned = ts.isBlock(fn.body)
      ? fn.body.statements.length === 1 &&
        !isNil(statement) &&
        ts.isReturnStatement(statement)
        ? statement.expression
        : undefined
      : fn.body;
    const opening = isNil(returned) ? undefined : unwrapExpression(returned);
    if (isNil(opening) || !ts.isJsxSelfClosingElement(opening)) return false;
    const [attribute, spread] = opening.attributes.properties;
    const value =
      !isNil(attribute) &&
      ts.isJsxAttribute(attribute) &&
      jsxAttributeName(attribute.name) === 'href' &&
      !isNil(attribute.initializer) &&
      ts.isJsxExpression(attribute.initializer)
        ? attribute.initializer.expression
        : undefined;
    if (
      opening.attributes.properties.length !== 2 ||
      isNil(value) ||
      !isReference(value, href.name) ||
      isNil(spread) ||
      !ts.isJsxSpreadAttribute(spread) ||
      !isReference(spread.expression, rest.name)
    )
      return false;

    const symbol = checker.getSymbolAtLocation(opening.tagName);
    const styled = symbol?.valueDeclaration;
    if (
      isNil(styled) ||
      !ts.isVariableDeclaration(styled) ||
      !isTopLevelConst(styled) ||
      !ts.isVariableDeclarationList(styled.parent) ||
      !ts.isVariableStatement(styled.parent.parent) ||
      styled.parent.parent.modifiers?.some(
        ({ kind }) => kind === ts.SyntaxKind.ExportKeyword,
      ) ||
      styled.getSourceFile() !== declaration.getSourceFile() ||
      isNil(styled.initializer) ||
      !ts.isCallExpression(styled.initializer) ||
      styled.initializer.arguments.length !== 2 ||
      isNil(runtimeTarget(styled.initializer.expression)) ||
      !isStyledFactory(styled.initializer.expression)
    )
      return false;
    const [link, recipe] = styled.initializer.arguments;
    if (isNil(link) || isNil(recipe) || !isNextLink(link)) return false;
    const recipeAlias = checker.getSymbolAtLocation(recipe)?.declarations?.[0];
    const button = runtimeTarget(recipe);
    const buttonSource = button?.valueDeclaration?.getSourceFile().fileName;
    if (
      isNil(recipeAlias) ||
      !ts.isImportSpecifier(recipeAlias) ||
      button?.name !== 'button' ||
      buttonSource?.replaceAll('\\', '/') !==
        `${root.replaceAll('\\', '/')}/${BUTTON_RECIPE_PATH}` ||
      !manifest.files.some(({ path }) => path === BUTTON_RECIPE_PATH)
    )
      return false;

    // StyledLinkは公開せず、JSX以外への持ち出しやdefaultPropsへの書き込みも許さない。
    const escapes = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        checker.getSymbolAtLocation(node) === symbol &&
        node !== styled.name &&
        node !== opening.tagName &&
        !ts.isTypeQueryNode(node.parent)
      )
        return true;
      return ts.forEachChild(node, escapes);
    };
    return !escapes(styled.getSourceFile());
  };

  return (opening: Opening, declaration: ts.Declaration | undefined) => {
    if (
      isNil(declaration) ||
      !ts.isVariableDeclaration(declaration) ||
      index.filePath(declaration) !== LINK_BUTTON_PATH ||
      !ts.isIdentifier(declaration.name) ||
      declaration.name.text !== 'LinkButton' ||
      !ts.isIdentifier(opening.tagName) ||
      runtimeTarget(opening.tagName)?.valueDeclaration !== declaration ||
      !isTopLevelConst(declaration)
    )
      return false;
    const known = verified.get(declaration) ?? knownShape(declaration);
    verified.set(declaration, known);
    return known;
  };
};
