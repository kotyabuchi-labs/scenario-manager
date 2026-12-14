import ts from 'typescript';

import { createMutableBuilderReader } from './databaseMutableBuilder';
import { createDatabaseParameters } from './databaseParameters';
import { returnExpressions, unwrapExpression } from './dependencyProvenance';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { DependencyProvenance } from './dependencyProvenance';

type Call = ts.CallExpression | ts.NewExpression;
type Bindings = Map<ts.Symbol, ts.Expression>;
const queryMethods = new Set([
  'select',
  'eq',
  'neq',
  'gte',
  'lt',
  'in',
  'is',
  'not',
  'or',
  'filter',
  'order',
  'range',
  'limit',
  'single',
  'maybeSingle',
]);
const builderClasses = new Set([
  'PostgrestQueryBuilder',
  'PostgrestFilterBuilder',
  'PostgrestTransformBuilder',
]);
const literal = (node: ts.Node | undefined) =>
  node && ts.isStringLiteralLike(node) ? node.text : undefined;
const sdkFile = (node: ts.Node, includeSsr = false) => {
  const file = node.getSourceFile().fileName.replaceAll('\\', '/');
  return (
    /\/node_modules\/@supabase\/(?:supabase-js|postgrest-js)\//.test(file) ||
    (includeSsr && /\/node_modules\/@supabase\/ssr\//.test(file))
  );
};
const memberName = (node: ts.Node) =>
  (ts.isMethodDeclaration(node) || ts.isMethodSignature(node)) &&
  (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
    ? node.name.text
    : undefined;

/** SDKの実宣言・receiver生成元・schema設定を独立に検証する。 */
export const createDatabaseResolver = (
  context: SourceContext,
  index: SourceIndex,
  provenance: DependencyProvenance,
) => {
  const method = (call: Call): 'table' | 'rpc' | undefined => {
    const signature = context.checker.getResolvedSignature(call)?.declaration;
    const expression = call.expression;
    const reference = ts.isPropertyAccessExpression(expression)
      ? expression.name
      : expression;
    const candidates = [
      ...(signature ? [signature] : []),
      ...provenance.declarations(reference),
    ].filter((node) => memberName(node));
    if (candidates.length === 0 || candidates.some((node) => !sdkFile(node)))
      return undefined;
    const name = candidates[0] && memberName(candidates[0]);
    return name === 'from' ? 'table' : name === 'rpc' ? 'rpc' : undefined;
  };
  const value = (
    input: ts.Expression,
    bindings: Bindings,
    seen = new Set<ts.Node>(),
  ): ts.Expression => {
    const expression = unwrapExpression(input);
    if (seen.has(expression)) return expression;
    seen.add(expression);
    const symbol = context.checker.getSymbolAtLocation(expression);
    const parameter = symbol && bindings.get(symbol);
    if (parameter) return value(parameter, bindings, seen);
    for (const declaration of provenance.declarations(expression)) {
      if (
        ts.isVariableDeclaration(declaration) &&
        ts.isVariableDeclarationList(declaration.parent) &&
        declaration.parent.flags & ts.NodeFlags.Const &&
        declaration.initializer
      )
        return value(declaration.initializer, bindings, seen);
    }
    return expression;
  };
  // object aliasはconstでもpropertyを書換えられるため、publicの証拠にしない。
  const optionValue = (
    input: ts.Expression,
    bindings: Bindings,
    seen = new Set<ts.Node>(),
  ): ts.Expression => {
    const expression = unwrapExpression(input);
    if (seen.has(expression)) return expression;
    seen.add(expression);
    const symbol = context.checker.getSymbolAtLocation(expression);
    const argument = symbol && bindings.get(symbol);
    return argument ? optionValue(argument, bindings, seen) : expression;
  };
  // undefinedは省略による既定値、nullは動的・未対応を表す。
  const property = (
    input: ts.Expression,
    name: string,
    bindings: Bindings,
  ): ts.Expression | null | undefined => {
    const expression = optionValue(input, bindings);
    if (
      !ts.isObjectLiteralExpression(expression) ||
      expression.properties.some(
        (entry) =>
          ts.isSpreadAssignment(entry) ||
          (entry.name && ts.isComputedPropertyName(entry.name)),
      )
    )
      return null;
    const found = expression.properties.findLast(
      (entry) =>
        entry.name &&
        (ts.isIdentifier(entry.name) || ts.isStringLiteral(entry.name)) &&
        entry.name.text === name,
    );
    if (!found) return undefined;
    if (ts.isPropertyAssignment(found)) return found.initializer;
    if (ts.isShorthandPropertyAssignment(found)) return found.name;
    return null;
  };
  const publicOptions = (
    options: ts.Expression | undefined,
    bindings: Bindings,
  ) => {
    if (!options) return true;
    const db = property(options, 'db', bindings);
    if (db === undefined) return true;
    if (db === null) return false;
    const schema = property(db, 'schema', bindings);
    return (
      schema === undefined ||
      (schema !== null && literal(value(schema, bindings)) === 'public')
    );
  };
  const isFactory = (
    call: Call,
    declaration: ts.SignatureDeclaration | ts.JSDocSignature,
  ) => {
    if (!sdkFile(declaration, true)) return false;
    if (ts.isNewExpression(call) && ts.isConstructorDeclaration(declaration))
      return (
        ts.isClassDeclaration(declaration.parent) &&
        declaration.parent.name?.text === 'SupabaseClient'
      );
    return (
      ts.isFunctionDeclaration(declaration) &&
      declaration.name &&
      ['createClient', 'createServerClient', 'createBrowserClient'].includes(
        declaration.name.text,
      )
    );
  };
  const publicSchema = (
    input: ts.Expression,
    bindings = new Map<ts.Symbol, ts.Expression>(),
    seen = new Set<ts.Node>(),
  ): boolean => {
    const expression = value(input, bindings);
    if (seen.has(expression)) return false;
    seen.add(expression);
    if (
      ts.isPropertyAccessExpression(expression) ||
      ts.isElementAccessExpression(expression)
    )
      return publicSchema(expression.expression, bindings, seen);
    if (ts.isConditionalExpression(expression))
      return (
        publicSchema(expression.whenTrue, bindings, new Set(seen)) &&
        publicSchema(expression.whenFalse, bindings, new Set(seen))
      );
    if (ts.isCallExpression(expression) || ts.isNewExpression(expression)) {
      const declaration =
        context.checker.getResolvedSignature(expression)?.declaration;
      if (
        declaration &&
        sdkFile(declaration) &&
        memberName(declaration) === 'schema'
      )
        return literal(expression.arguments?.[0]) === 'public';
      if (declaration && isFactory(expression, declaration))
        return publicOptions(expression.arguments?.[2], bindings);
      const fn = index.resolveFunction(expression.expression);
      if (fn) {
        // parameterへ渡すobjectはwrapper内で変異し得るため、副作用statementを許可しない。
        if (
          fn.node.parameters.length > 0 &&
          ts.isBlock(fn.node.body) &&
          (fn.node.body.statements.length !== 1 ||
            !fn.node.body.statements.every(ts.isReturnStatement))
        )
          return false;
        const argumentsByParameter = new Map(bindings);
        fn.node.parameters.forEach((parameter, position) => {
          const argument =
            expression.arguments?.[position] ?? parameter.initializer;
          const symbol = context.checker.getSymbolAtLocation(parameter.name);
          if (symbol && argument) argumentsByParameter.set(symbol, argument);
        });
        const returns = returnExpressions(fn);
        return (
          returns.length > 0 &&
          returns.every((returned) =>
            publicSchema(returned, argumentsByParameter, new Set(seen)),
          )
        );
      }
    }
    return false;
  };
  const namedMethod = (call: Call) => {
    const expression = call.expression;
    if (
      !ts.isPropertyAccessExpression(expression) ||
      expression.questionDotToken ||
      !ts.isIdentifier(expression.name) ||
      (ts.isCallExpression(call) && call.questionDotToken)
    )
      return undefined;
    const declaration = context.checker.getResolvedSignature(call)?.declaration;
    const declarations = provenance.declarations(expression.name);
    return { expression, declaration, declarations };
  };
  const injectedClient = createDatabaseParameters(context, index, (call) => {
    const access = namedMethod(call);
    return Boolean(
      access?.declaration &&
        method(call) &&
        access.declarations.length > 0 &&
        access.declarations.every(
          (origin) => sdkFile(origin) && memberName(origin),
        ),
    );
  });
  const verifiedFactory = (factory: ts.Expression) =>
    provenance.externalImplementation(factory) && publicSchema(factory);
  const dbCalls = new WeakMap<
    Call,
    {
      kind: 'table' | 'rpc';
      hasKnownClient: boolean;
      hasPublicSchema: boolean;
    }
  >();
  const resolve = (call: Call) => {
    const cached = dbCalls.get(call);
    if (cached) return cached;
    const kind = method(call);
    if (!kind) return undefined;
    const access = namedMethod(call);
    const hasProvenArgument =
      access !== undefined &&
      access.declarations.length > 0 &&
      access.declarations.every(
        (origin) => sdkFile(origin) && memberName(origin),
      ) &&
      injectedClient(access.expression.expression, verifiedFactory);
    const result = {
      kind,
      hasKnownClient:
        hasProvenArgument || provenance.externalImplementation(call.expression),
      hasPublicSchema: hasProvenArgument || publicSchema(call.expression),
    };
    dbCalls.set(call, result);
    return result;
  };
  const fluentMethod = (call: ts.CallExpression) => {
    const access = namedMethod(call);
    if (
      !access ||
      !ts.isIdentifier(access.expression.name) ||
      !queryMethods.has(access.expression.name.text) ||
      !access.declaration ||
      access.declarations.length === 0
    )
      return undefined;
    const all = [access.declaration, ...access.declarations];
    const genuine = all.every(
      (item) =>
        /\/node_modules\/@supabase\/postgrest-js\//u.test(
          item.getSourceFile().fileName.replaceAll('\\', '/'),
        ) &&
        ts.isMethodDeclaration(item) &&
        ts.isClassDeclaration(item.parent) &&
        item.parent.name !== undefined &&
        builderClasses.has(item.parent.name.text),
    );
    return genuine ? access.expression : undefined;
  };

  const knownDb = (call: ts.CallExpression) => {
    const db = resolve(call);
    return db?.hasKnownClient === true &&
      db.hasPublicSchema &&
      literal(call.arguments[0]) !== undefined
      ? db
      : undefined;
  };

  const freshFactory = (
    input: ts.Expression,
    visited = new Set<ts.Node>(),
  ): boolean => {
    const factory = unwrapExpression(input);
    if (
      visited.has(factory) ||
      !(ts.isCallExpression(factory) || ts.isNewExpression(factory))
    )
      return false;
    const declaration =
      context.checker.getResolvedSignature(factory)?.declaration;
    if (declaration && isFactory(factory, declaration)) {
      const path = declaration.getSourceFile().fileName.replaceAll('\\', '/');
      // ブラウザー用factoryは、別の呼び出しから使われたclientを返し得る。
      if (
        ts.isNewExpression(factory) ||
        (ts.isFunctionDeclaration(declaration) &&
          declaration.name?.text === 'createClient')
      )
        return /\/node_modules\/@supabase\/supabase-js\//u.test(path);
      return (
        ts.isFunctionDeclaration(declaration) &&
        declaration.name?.text === 'createServerClient' &&
        /\/node_modules\/@supabase\/ssr\//u.test(path)
      );
    }
    const relay = index.resolveFunction(factory.expression);
    if (!relay) return false;
    const returns = returnExpressions(relay);
    const nested = new Set([...visited, factory]);
    return (
      returns.length > 0 &&
      returns.every((result) => freshFactory(result, nested))
    );
  };

  const tableWithStableClient = (root: ts.CallExpression) => {
    const db = knownDb(root);
    if (db?.kind !== 'table') return false;
    const access = namedMethod(root);
    if (!access) return false;
    const receiver = unwrapExpression(access.expression.expression);
    if (freshFactory(receiver)) return true;
    if (!ts.isIdentifier(receiver)) return false;
    const symbol = context.checker.getSymbolAtLocation(receiver);
    const declaration = symbol?.valueDeclaration;
    if (!declaration) return false;
    if (ts.isParameter(declaration))
      return injectedClient(
        receiver,
        (factory) => verifiedFactory(factory) && freshFactory(factory),
      );
    if (
      !ts.isVariableDeclaration(declaration) ||
      !declaration.initializer ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) ||
      !ts.isVariableStatement(declaration.parent.parent) ||
      !ts.isBlock(declaration.parent.parent.parent) ||
      declaration.getEnd() >= receiver.getStart() ||
      receiver.end > declaration.parent.parent.parent.end ||
      !freshFactory(declaration.initializer)
    )
      return false;
    const usedEarlier = (node: ts.Node): true | undefined => {
      if (node.end <= declaration.getEnd() || node.pos >= receiver.getStart())
        return undefined;
      if (ts.isIdentifier(node) && node.getStart() < receiver.getStart()) {
        const parent = node.parent;
        const reference = ts.isShorthandPropertyAssignment(parent)
          ? context.checker.getShorthandAssignmentValueSymbol(parent)
          : context.checker.getSymbolAtLocation(node);
        if (reference === symbol) return true;
      }
      return ts.forEachChild(node, usedEarlier);
    };
    return !usedEarlier(declaration.parent.parent.parent);
  };

  const readMutableBuilder = createMutableBuilderReader(
    context,
    index,
    (call) =>
      fluentMethod(call) !== undefined &&
      !call.arguments.some(ts.isSpreadElement),
    (initializer) => {
      let root = initializer;
      while (
        ts.isCallExpression(root) &&
        !root.arguments.some(ts.isSpreadElement)
      ) {
        const member = fluentMethod(root);
        if (!member) return tableWithStableClient(root);
        root = member.expression;
      }
      return false;
    },
  );

  const chains = new WeakMap<Call, boolean>();
  const isKnownQueryBuilder = (call: Call): boolean => {
    const cached = chains.get(call);
    if (cached !== undefined) return cached;
    if (!ts.isCallExpression(call)) return false;
    const member = fluentMethod(call);
    if (!member) return false;
    const receiver = unwrapExpression(member.expression);
    const known =
      ts.isCallExpression(receiver) && !receiver.questionDotToken
        ? isKnownQueryBuilder(receiver) || knownDb(receiver) !== undefined
        : ts.isIdentifier(receiver) && readMutableBuilder(receiver);
    chains.set(call, known);
    return known;
  };
  return { resolve, isKnownQueryBuilder };
};
