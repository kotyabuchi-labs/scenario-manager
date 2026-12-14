import { isNil } from 'ramda';
import ts from 'typescript';

import {
  createDependencyProvenance,
  unwrapExpression,
} from './dependencyProvenance';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { Opening } from './surfaceAdapters';

const ssrModulePath =
  /\/node_modules\/@phosphor-icons\/react\/dist\/ssr\/([A-Za-z][A-Za-z0-9]*)\.d\.ts$/u;
const iconWeights = new Set([
  'regular',
  'thin',
  'light',
  'bold',
  'fill',
  'duotone',
]);

type StaticClass = (value: ts.Expression) => boolean;

const isDecorativeProp = (
  prop: ts.JsxAttributeLike,
  isStaticClass?: StaticClass,
) => {
  if (!ts.isJsxAttribute(prop) || !ts.isIdentifier(prop.name)) return false;
  const name = prop.name.text;
  const value = prop.initializer;
  if (isNil(value)) return name === 'aria-hidden' || name === 'mirrored';
  const input = ts.isJsxExpression(value) ? value.expression : value;
  if (isNil(input)) return false;
  const literal = unwrapExpression(input);
  const text = ts.isStringLiteral(literal) ? literal.text : undefined;
  switch (name) {
    case 'aria-hidden':
      return text === 'true' || literal.kind === ts.SyntaxKind.TrueKeyword;
    case 'mirrored':
      return (
        literal.kind === ts.SyntaxKind.TrueKeyword ||
        literal.kind === ts.SyntaxKind.FalseKeyword
      );
    case 'size':
      return !isNil(text) || ts.isNumericLiteral(literal);
    case 'weight':
      return !isNil(text) && iconWeights.has(text);
    case 'className':
      return !isNil(text) || isStaticClass?.(input) === true;
    case 'color':
    case 'data-icon':
      return !isNil(text);
    default:
      return false;
  }
};

/** 固定版SSRの同名アイコンだけを、子と転送可能な属性がないSVGとして認める。 */
export const isDecorativePhosphorIcon = (
  opening: Opening,
  name: string,
  localDeclaration: ts.Declaration | undefined,
  exportedDeclaration: ts.Declaration | undefined,
  isStaticClass: StaticClass,
) => {
  if (
    !ts.isJsxSelfClosingElement(opening) ||
    isNil(localDeclaration) ||
    !ts.isImportSpecifier(localDeclaration) ||
    isNil(exportedDeclaration) ||
    !ts.isVariableDeclaration(exportedDeclaration) ||
    isNil(exportedDeclaration.type) ||
    !ts.isTypeReferenceNode(exportedDeclaration.type) ||
    !ts.isIdentifier(exportedDeclaration.type.typeName) ||
    exportedDeclaration.type.typeName.text !== 'Icon'
  )
    return false;

  // 2.1.10の各SSRファイルは固定weightsをSSRBaseに渡す。基底の任意propsはSVGへ転送される。
  const file = exportedDeclaration
    .getSourceFile()
    .fileName.replaceAll('\\', '/');
  const stem = ssrModulePath.exec(file)?.[1];
  const hidden = opening.attributes.properties.some(
    (property) =>
      ts.isJsxAttribute(property) &&
      ts.isIdentifier(property.name) &&
      property.name.text === 'aria-hidden' &&
      isDecorativeProp(property),
  );
  return (
    !isNil(stem) &&
    (name === stem || name === `${stem}Icon`) &&
    opening.attributes.properties.every((property) =>
      isDecorativeProp(property, hidden ? isStaticClass : undefined),
    )
  );
};

/** 実stylesheetのexportが既知Panda出力を使うときだけ、静的なclassNameとして扱う。 */
export const createStaticPandaClassVerifier = (
  context: SourceContext,
  index: SourceIndex,
  safeQualifier: (
    symbol: ts.Symbol,
    declaration: ts.NamespaceImport,
  ) => boolean,
): StaticClass => {
  const { checker } = context;
  const provenance = createDependencyProvenance(context, index);
  const known = new WeakMap<ts.VariableDeclaration, boolean>();
  const isStaticRule = (rule: ts.ObjectLiteralElementLike) =>
    ts.isPropertyAssignment(rule) &&
    (ts.isIdentifier(rule.name) || ts.isStringLiteral(rule.name)) &&
    rule.name.text !== '__proto__' &&
    (ts.isStringLiteral(rule.initializer) ||
      ts.isNumericLiteral(rule.initializer));

  const isCssClass = (declaration: ts.VariableDeclaration) => {
    const call = declaration.initializer;
    if (
      !call ||
      !ts.isCallExpression(call) ||
      call.questionDotToken ||
      !ts.isIdentifier(call.expression) ||
      call.arguments.length !== 1
    )
      return false;
    const factory = checker.getSymbolAtLocation(call.expression)
      ?.declarations?.[0];
    if (
      !factory ||
      !ts.isImportSpecifier(factory) ||
      (factory.propertyName ?? factory.name).text !== 'css' ||
      ts.isTypeOnlyImportOrExportDeclaration(factory)
    )
      return false;
    let symbol = checker.getSymbolAtLocation(call.expression);
    const visited = new Set<ts.Symbol>();
    while (symbol && symbol.flags & ts.SymbolFlags.Alias) {
      if (
        visited.has(symbol) ||
        symbol.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)
      )
        return false;
      visited.add(symbol);
      symbol = checker.getImmediateAliasedSymbol(symbol);
    }
    const origin = symbol?.valueDeclaration;
    const rules = call.arguments[0];
    return (
      origin !== undefined &&
      provenance.generatedPath(origin) === 'styled-system/css/css.d.ts' &&
      rules !== undefined &&
      ts.isObjectLiteralExpression(rules) &&
      rules.properties.every(isStaticRule)
    );
  };

  return (member) => {
    if (
      !ts.isPropertyAccessExpression(member) ||
      member.questionDotToken ||
      !ts.isIdentifier(member.expression)
    )
      return false;
    const symbol = checker.getSymbolAtLocation(member.expression);
    const binding = symbol?.declarations?.[0];
    const declaration = checker.getSymbolAtLocation(
      member.name,
    )?.valueDeclaration;
    if (
      !symbol ||
      !binding ||
      !ts.isNamespaceImport(binding) ||
      binding.parent.isTypeOnly ||
      !declaration ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) ||
      !ts.isVariableStatement(declaration.parent.parent) ||
      !ts.isSourceFile(declaration.parent.parent.parent) ||
      !index.filePath(declaration)?.endsWith('/styles.ts')
    )
      return false;
    const module = checker.getAliasedSymbol(symbol);
    if (
      !module.declarations?.some(
        (node) => node === declaration.getSourceFile(),
      ) ||
      !safeQualifier(symbol, binding)
    )
      return false;
    const result = known.get(declaration) ?? isCssClass(declaration);
    known.set(declaration, result);
    return result;
  };
};
