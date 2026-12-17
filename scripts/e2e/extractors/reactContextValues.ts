import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { createTrustedCalls, MAX_ALIAS_DEPTH } from './trustedCalls';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { Opening } from './surfaceAdapters';

type Provider = { opening: Opening; value: ts.Expression | undefined };
type ContextValues = {
  id: string;
  declaration: ts.VariableDeclaration;
  defaultValue: ts.Expression;
  providers: Provider[];
};
type ContextRead = {
  context: ContextValues;
  rejectsNullish: boolean;
  member?: string;
};

const constant = (node: ts.Node | undefined): node is ts.VariableDeclaration =>
  !isNil(node) &&
  ts.isVariableDeclaration(node) &&
  ts.isVariableDeclarationList(node.parent) &&
  (node.parent.flags & ts.NodeFlags.Const) !== 0;

const isTag = (node: ts.Node) =>
  (ts.isJsxOpeningElement(node.parent) ||
    ts.isJsxSelfClosingElement(node.parent) ||
    ts.isJsxClosingElement(node.parent)) &&
  node.parent.tagName === node;

const providerTag = (node: ts.Identifier) => {
  if (isTag(node)) return node;
  const parent = node.parent;
  return ts.isPropertyAccessExpression(parent) &&
    parent.expression === node &&
    parent.name.text === 'Provider' &&
    isTag(parent)
    ? parent
    : undefined;
};

const valueAttributes = (opening: Opening) =>
  opening.attributes.properties.filter(
    (property): property is ts.JsxAttribute =>
      ts.isJsxAttribute(property) &&
      ts.isIdentifier(property.name) &&
      property.name.text === 'value',
  );

/** value属性が1つに定まり、spreadによる上書きがないことを確認する。 */
export const contextValueAttribute = (opening: Opening) => {
  const values = valueAttributes(opening);
  return values.length === 1 &&
    !opening.attributes.properties.some(ts.isJsxSpreadAttribute)
    ? values[0]
    : undefined;
};

const providerValue = (opening: Opening) => {
  const initializer = contextValueAttribute(opening)?.initializer;
  return !isNil(initializer) && ts.isJsxExpression(initializer)
    ? initializer.expression
    : undefined;
};

const isTypePosition = (node: ts.Node) => {
  for (let parent = node.parent; !isNil(parent); parent = parent.parent) {
    if (ts.isTypeNode(parent) && !ts.isExpressionWithTypeArguments(parent))
      return true;
    if (!ts.isQualifiedName(parent)) return false;
  }
  return false;
};

const buildLookup = (context: SourceContext, index: SourceIndex) => {
  const { checker, program } = context;
  const trusted = createTrustedCalls(context, index);
  const candidates = new Map<ts.Symbol, ContextValues>();
  const occurrences = new Map<string, number>();
  const rejected = new Set<ts.Symbol>();
  const byOpening = new Map<Opening, ContextValues>();
  const files = new Set(context.files.map(({ sourceFile }) => sourceFile));
  const projectFiles = program
    .getSourceFiles()
    .filter(
      (file) =>
        !program.isSourceFileDefaultLibrary(file) &&
        !program.isSourceFileFromExternalLibrary(file) &&
        !file.fileName.replaceAll('\\', '/').includes('/node_modules/') &&
        (files.has(file) ||
          !/\.(?:stories|story)\.[jt]sx?$/u.test(file.fileName)),
    );
  const identify = (input: ts.Symbol | undefined, runtime = false) => {
    const seen = new Set<ts.Symbol>();
    let symbol = input;
    while (!isNil(symbol) && !seen.has(symbol)) {
      seen.add(symbol);
      if (
        runtime &&
        symbol.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)
      )
        return undefined;
      if ((symbol.flags & ts.SymbolFlags.Alias) !== 0) {
        symbol = runtime
          ? checker.getImmediateAliasedSymbol(symbol)
          : checker.getAliasedSymbol(symbol);
        continue;
      }
      const declaration = symbol.valueDeclaration;
      if (
        !isNil(declaration) &&
        ts.isExportAssignment(declaration) &&
        !declaration.isExportEquals &&
        ts.isIdentifier(declaration.expression)
      ) {
        symbol = index.valueSymbol(declaration.expression);
        continue;
      }
      return symbol;
    }
    return undefined;
  };
  const runtimeSymbol = (node: ts.Node) =>
    identify(index.valueSymbol(node), true);
  const findContexts = (node: ts.Node) => {
    if (
      constant(node) &&
      ts.isIdentifier(node.name) &&
      !isNil(node.initializer)
    ) {
      const factory = unwrapExpression(node.initializer);
      if (
        ts.isCallExpression(factory) &&
        isNil(factory.questionDotToken) &&
        factory.arguments.length === 1 &&
        trusted.isPackageExport(factory.expression, 'react', 'createContext')
      ) {
        const value = factory.arguments[0];
        const symbol = checker.getSymbolAtLocation(node.name);
        if (
          !isNil(value) &&
          !ts.isSpreadElement(value) &&
          !isNil(symbol) &&
          symbol.declarations?.length === 1
        ) {
          const owner =
            index.enclosingFunction(node)?.id ?? index.moduleId(node);
          const name = `${owner}:${encodeURIComponent(node.name.text)}`;
          const occurrence = occurrences.get(name) ?? 0;
          occurrences.set(name, occurrence + 1);
          candidates.set(symbol, {
            id: `${name}:${occurrence}`,
            declaration: node,
            defaultValue: value,
            providers: [],
          });
        }
      }
    }
    ts.forEachChild(node, findContexts);
  };
  for (const file of files) findContexts(file);

  const directRead = (call: ts.CallExpression) => {
    const argument = call.arguments[0];
    if (
      !isNil(call.questionDotToken) ||
      call.arguments.length !== 1 ||
      isNil(argument) ||
      !ts.isIdentifier(argument)
    )
      return undefined;
    const symbol = runtimeSymbol(argument);
    const entry =
      isNil(symbol) || rejected.has(symbol)
        ? undefined
        : candidates.get(symbol);
    return !isNil(entry) &&
      trusted.isPackageExport(call.expression, 'react', 'useContext')
      ? entry
      : undefined;
  };
  const rejectModule = (specifier: ts.Expression | undefined) => {
    const symbol = isNil(specifier)
      ? undefined
      : checker.getSymbolAtLocation(specifier);
    if (isNil(symbol)) return;
    for (const exported of checker.getExportsOfModule(symbol)) {
      const target = identify(exported);
      if (!isNil(target) && candidates.has(target)) rejected.add(target);
    }
  };
  const inspect = (node: ts.Node) => {
    if (ts.isNamespaceImport(node))
      rejectModule(node.parent.parent.moduleSpecifier);
    if (ts.isNamespaceExport(node)) rejectModule(node.parent.moduleSpecifier);
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === 'require'))
    )
      rejectModule(node.arguments[0]);

    if (ts.isIdentifier(node)) {
      const symbol = identify(index.valueSymbol(node));
      const entry = isNil(symbol) ? undefined : candidates.get(symbol);
      if (!isNil(symbol) && !isNil(entry)) {
        const parent = node.parent;
        const tag = providerTag(node);
        if (!isNil(tag) && runtimeSymbol(node) === symbol) {
          const opening = tag.parent;
          if (
            ts.isJsxOpeningElement(opening) ||
            ts.isJsxSelfClosingElement(opening)
          ) {
            if (valueAttributes(opening).length === 0) rejected.add(symbol);
            entry.providers.push({
              opening,
              value: files.has(opening.getSourceFile())
                ? providerValue(opening)
                : undefined,
            });
            byOpening.set(opening, entry);
          }
        } else if (
          node !== entry.declaration.name &&
          !ts.isImportSpecifier(parent) &&
          !ts.isImportClause(parent) &&
          !ts.isExportSpecifier(parent) &&
          !isTypePosition(node) &&
          !(ts.isExportAssignment(parent) && !parent.isExportEquals) &&
          !(
            ts.isCallExpression(parent) &&
            parent.arguments[0] === node &&
            directRead(parent) === entry
          )
        ) {
          rejected.add(symbol);
        }
      }
    }
    ts.forEachChild(node, inspect);
  };
  if (candidates.size > 0) {
    for (const file of projectFiles) inspect(file);
    for (const symbol of rejected) candidates.delete(symbol);
  }

  const provider = (opening: Opening) => {
    const entry = byOpening.get(opening);
    if (isNil(entry) || isNil(contextValueAttribute(opening))) return undefined;
    const symbol = checker.getSymbolAtLocation(entry.declaration.name);
    return !isNil(symbol) && candidates.has(symbol)
      ? { context: entry, value: providerValue(opening) }
      : undefined;
  };

  const guarded = (statement: ts.Statement, local: ts.Symbol | undefined) => {
    if (
      !ts.isIfStatement(statement) ||
      !isNil(statement.elseStatement) ||
      isNil(local)
    )
      return false;
    const test = unwrapExpression(statement.expression);
    const operand =
      ts.isPrefixUnaryExpression(test) &&
      test.operator === ts.SyntaxKind.ExclamationToken
        ? test.operand
        : ts.isCallExpression(test) &&
            test.arguments.length === 1 &&
            trusted.isPackageExport(test.expression, 'ramda', 'isNil')
          ? test.arguments[0]
          : undefined;
    const body = statement.thenStatement;
    const thrown =
      ts.isBlock(body) && body.statements.length === 1
        ? body.statements[0]
        : body;
    return (
      !isNil(operand) &&
      ts.isIdentifier(operand) &&
      checker.getSymbolAtLocation(operand) === local &&
      !isNil(thrown) &&
      ts.isThrowStatement(thrown)
    );
  };

  /** 戻り値に加工を加えない同期関数だけをContextの読み取りとみなす。 */
  const readCall = (call: ts.CallExpression): ContextRead | undefined => {
    if (candidates.size === 0) return undefined;
    const direct = directRead(call);
    if (!isNil(direct)) return { context: direct, rejectsNullish: false };
    if (
      !isNil(call.questionDotToken) ||
      call.arguments.length !== 0 ||
      !ts.isIdentifier(call.expression) ||
      isNil(runtimeSymbol(call.expression))
    )
      return undefined;
    const fn = index.resolveFunction(call.expression)?.node;
    if (
      isNil(fn) ||
      (!ts.isFunctionDeclaration(fn) &&
        !ts.isArrowFunction(fn) &&
        !ts.isFunctionExpression(fn)) ||
      fn.parameters.length !== 0 ||
      ('asteriskToken' in fn && !isNil(fn.asteriskToken)) ||
      ts
        .getModifiers(fn)
        ?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)
    )
      return undefined;
    const body = fn.body;
    if (isNil(body)) return undefined;
    const readExpression = (
      expression: ts.Expression | undefined,
      rejectsNullish = false,
    ) => {
      if (isNil(expression)) return undefined;
      const value = unwrapExpression(expression);
      const entry = ts.isCallExpression(value) ? directRead(value) : undefined;
      return isNil(entry) || trusted.isReassigned(call.expression)
        ? undefined
        : { context: entry, rejectsNullish };
    };
    if (!ts.isBlock(body)) return readExpression(body);
    const [first, middle, last] = body.statements;
    if (
      body.statements.length === 1 &&
      !isNil(first) &&
      ts.isReturnStatement(first)
    )
      return readExpression(first.expression);
    if (
      (body.statements.length !== 2 && body.statements.length !== 3) ||
      isNil(first) ||
      !ts.isVariableStatement(first) ||
      first.declarationList.declarations.length !== 1
    )
      return undefined;
    const declaration = first.declarationList.declarations[0];
    const returned = last ?? middle;
    if (
      !constant(declaration) ||
      !ts.isIdentifier(declaration.name) ||
      isNil(returned) ||
      !ts.isReturnStatement(returned) ||
      isNil(returned.expression)
    )
      return undefined;
    const local = checker.getSymbolAtLocation(declaration.name);
    if (
      isNil(local) ||
      checker.getSymbolAtLocation(returned.expression) !== local ||
      (body.statements.length === 3 &&
        (isNil(middle) || !guarded(middle, local)))
    )
      return undefined;
    return readExpression(
      declaration.initializer,
      body.statements.length === 3,
    );
  };

  /** constの別名・単一メンバーの参照・分割代入をたどる。 */
  const read = (input: ts.Expression): ContextRead | undefined => {
    if (candidates.size === 0) return undefined;
    const seen = new Set<ts.Node>();
    const visit = (
      expression: ts.Expression,
      depth: number,
    ): ContextRead | undefined => {
      const value = unwrapExpression(expression);
      if (depth >= MAX_ALIAS_DEPTH || seen.has(value)) return undefined;
      seen.add(value);
      if (ts.isCallExpression(value)) return readCall(value);
      if (
        ts.isPropertyAccessExpression(value) &&
        isNil(value.questionDotToken)
      ) {
        const receiver = visit(value.expression, depth + 1);
        return isNil(receiver) ||
          !isNil(receiver.member) ||
          trusted.hasPropertyWrite(value.expression, value.name.text)
          ? undefined
          : { ...receiver, member: value.name.text };
      }
      if (!ts.isIdentifier(value)) return undefined;
      const declaration = runtimeSymbol(value)?.valueDeclaration;
      if (constant(declaration) && !isNil(declaration.initializer)) {
        const result = visit(declaration.initializer, depth + 1);
        return isNil(result) || trusted.isReassigned(value)
          ? undefined
          : result;
      }
      if (
        isNil(declaration) ||
        !ts.isBindingElement(declaration) ||
        !isNil(declaration.initializer) ||
        !isNil(declaration.dotDotDotToken) ||
        !ts.isObjectBindingPattern(declaration.parent) ||
        !constant(declaration.parent.parent) ||
        isNil(declaration.parent.parent.initializer)
      )
        return undefined;
      const initializer = declaration.parent.parent.initializer;
      const member = trusted.staticName(
        declaration.propertyName ?? declaration.name,
      );
      const receiver = visit(initializer, depth + 1);
      return isNil(member) ||
        isNil(receiver) ||
        !isNil(receiver.member) ||
        trusted.isReassigned(value) ||
        trusted.hasPropertyWrite(initializer, member)
        ? undefined
        : { ...receiver, member };
    };
    return visit(input, 0);
  };

  /** オブジェクトの静的なプロパティだけを選び、動的なvalueは保留する。 */
  const memberValue = (input: ts.Expression, member: string | undefined) => {
    if (isNil(member)) return input;
    let value = unwrapExpression(input);
    const seen = new Set<ts.Node>();
    while (ts.isIdentifier(value)) {
      if (
        seen.has(value) ||
        seen.size >= MAX_ALIAS_DEPTH ||
        trusted.hasPropertyWrite(value, member)
      )
        return undefined;
      seen.add(value);
      const declaration = runtimeSymbol(value)?.valueDeclaration;
      if (!constant(declaration) || isNil(declaration.initializer))
        return undefined;
      value = unwrapExpression(declaration.initializer);
    }
    if (
      !ts.isObjectLiteralExpression(value) ||
      value.properties.some(
        (property) =>
          ts.isSpreadAssignment(property) ||
          isNil(trusted.staticName(property.name)),
      )
    )
      return undefined;
    const matching = value.properties.filter(
      (property) => trusted.staticName(property.name) === member,
    );
    const property = matching[0];
    if (matching.length !== 1 || isNil(property)) return undefined;
    if (ts.isPropertyAssignment(property)) return property.initializer;
    if (
      ts.isShorthandPropertyAssignment(property) &&
      isNil(property.objectAssignmentInitializer)
    )
      return property.name;
    return undefined;
  };
  return {
    provider,
    read,
    readCall,
    memberValue,
    isRuntimeReference: (node: ts.Identifier) => !isNil(runtimeSymbol(node)),
  };
};

const lookups = new WeakMap<SourceContext, ReturnType<typeof buildLookup>>();

/** ProgramごとにContextの参照とProviderを検査し、値の出所だけを共有する。 */
export const createReactContextValues = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const cached = lookups.get(context);
  if (!isNil(cached)) return cached;
  const result = buildLookup(context, index);
  lookups.set(context, result);
  return result;
};
