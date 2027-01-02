import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import {
  isProgramValueWritten,
  readObjectLiteralMember,
  typeOnlyAlias,
} from './localParameterCallers';
import { MAX_ALIAS_DEPTH } from './trustedCalls';
import { isWritten } from './writeTargets';

import type { SourceContext } from '../source';
import type { FunctionRecord, SourceIndex } from '../sourceIndex';
import type { DependencyProvenance } from './dependencyProvenance';
import type { createTrustedCalls } from './trustedCalls';

const constructors = new Set([
  'array',
  'boolean',
  'enum',
  'instanceof',
  'literal',
  'null',
  'number',
  'object',
  'string',
  'undefined',
  'union',
  'unknown',
  'uuid',
]);
const modifiers = new Set([
  'catch',
  'check',
  'datetime',
  'default',
  'extend',
  'int',
  'length',
  'max',
  'min',
  'nonempty',
  'nullable',
  'nullish',
  'optional',
  'or',
  'pipe',
  'positive',
  'refine',
  'regex',
  'superRefine',
  'transform',
  'trim',
  'unwrap',
  'url',
]);
const validationCallbacks = new Set(['refine', 'superRefine', 'transform']);
const validationMethods = new Set(['safeParse', 'parse']);
/** `.check(...)` に渡せる、zod の classic が返す検査の構築。 */
const checkFactories = new Set(['refine', 'superRefine']);
const classic =
  /\/node_modules\/zod\/v4\/classic\/(?:schemas|external)\.d\.(?:cts|mts|ts)$/u;
const coerce = /\/node_modules\/zod\/v4\/classic\/coerce\.d\.(?:cts|mts|ts)$/u;
const fromClassic = (node: ts.Node) =>
  classic.test(node.getSourceFile().fileName.replaceAll('\\', '/'));
const fromRefinementCtx = (node: ts.Node) =>
  /\/node_modules\/zod\/v4\/(?:classic|core)\/(?:schemas|api|external)\.d\.(?:cts|mts|ts)$/u.test(
    node.getSourceFile().fileName.replaceAll('\\', '/'),
  ) &&
  ts.isMethodSignature(node) &&
  ts.isInterfaceDeclaration(node.parent) &&
  /^\$?RefinementCtx$/u.test(node.parent.name.text);

type Construction = {
  call: ts.CallExpression;
  name: string;
  receiver?: Construction;
};

const runtimeZodImport = (declaration: ts.Declaration | undefined) => {
  if (
    !declaration ||
    !ts.isImportSpecifier(declaration) ||
    declaration.isTypeOnly
  )
    return false;
  const clause = declaration.parent.parent;
  const source = clause.parent.moduleSpecifier;
  return (
    !clause.isTypeOnly &&
    (declaration.propertyName ?? declaration.name).text === 'z' &&
    ts.isStringLiteral(source) &&
    (source.text === 'zod' || source.text === 'zod/v4')
  );
};

/** 実宣言と構築元を確認し、検証時に実行される関数も集める。 */
export const createZodConstructionReader = (
  context: SourceContext,
  index: SourceIndex,
  provenance: DependencyProvenance,
  trustedCalls: ReturnType<typeof createTrustedCalls>,
  /** 検証の中から呼ぶ、行き先の分からない外部の関数を通すか。画面の操作では、遷移などを見落とすので通さない。 */
  { allowExternal = true }: { allowExternal?: boolean } = {},
) => {
  const { checker, program } = context;
  const results = new WeakMap<
    ts.CallExpression,
    readonly FunctionRecord[] | undefined
  >();
  const activeCalls = new Set<ts.CallExpression>();
  const namespaces = new WeakMap<ts.Symbol, boolean>();
  const safeNamespace = (identifier: ts.Identifier) => {
    const symbol = checker.getSymbolAtLocation(identifier);
    const declaration = symbol?.declarations?.[0];
    if (!symbol || !declaration || !runtimeZodImport(declaration)) return false;
    const cached = namespaces.get(symbol);
    if (cached !== undefined) return cached;
    const visit = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        !ts.isImportSpecifier(node.parent) &&
        !ts.isQualifiedName(node.parent)
      ) {
        const parent = node.parent;
        const reference = ts.isShorthandPropertyAssignment(parent)
          ? checker.getShorthandAssignmentValueSymbol(parent)
          : checker.getSymbolAtLocation(node);
        if (reference === symbol) {
          let member: ts.Node = node;
          while (
            ts.isPropertyAccessExpression(member.parent) &&
            member.parent.expression === member &&
            !member.parent.questionDotToken
          )
            member = member.parent;
          if (
            member === node ||
            !ts.isCallExpression(member.parent) ||
            member.parent.expression !== member ||
            member.parent.questionDotToken
          )
            return true;
        }
      }
      return ts.forEachChild(node, visit);
    };
    const safe = !visit(identifier.getSourceFile());
    namespaces.set(symbol, safe);
    return safe;
  };

  // hasPropertyWrite は引数への値渡しも対象にするため、ここでは program の実際の書き込みを索引化する。
  const propertyWrites = new Set<ts.Symbol>();
  const valueSymbol = (node: ts.Node) => {
    const symbol = index.valueSymbol(node);
    return !isNil(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  };
  const recordPropertyWrite = (input: ts.Expression, seen: Set<ts.Symbol>) => {
    const value = unwrapExpression(input);
    if (
      ts.isPropertyAccessExpression(value) ||
      ts.isElementAccessExpression(value)
    ) {
      const member = valueSymbol(value);
      if (!isNil(member)) propertyWrites.add(member);
      recordPropertyWrite(value.expression, seen);
      return;
    }
    if (!ts.isIdentifier(value)) return;
    const symbol = valueSymbol(value);
    if (isNil(symbol) || seen.has(symbol)) return;
    seen.add(symbol);
    propertyWrites.add(symbol);
    const alias = trustedCalls.alias(value);
    if (!isNil(alias)) recordPropertyWrite(alias, seen);
  };
  const visitWrites = (node: ts.Node) => {
    if (
      (ts.isPropertyAccessExpression(node) ||
        ts.isElementAccessExpression(node)) &&
      isWritten(node)
    )
      recordPropertyWrite(node.expression, new Set());
    ts.forEachChild(node, visitWrites);
  };
  for (const file of program.getSourceFiles())
    if (!file.isDeclarationFile) visitWrites(file);

  const stable = (value: ts.Identifier) => {
    const symbol = valueSymbol(value);
    return (
      !isNil(symbol) &&
      !typeOnlyAlias(checker, index.valueSymbol(value)) &&
      !trustedCalls.isReassigned(value) &&
      !isProgramValueWritten(context, symbol) &&
      !propertyWrites.has(symbol)
    );
  };
  const schemaInitializer = (value: ts.Identifier) => {
    const declaration = trustedCalls.sole(valueSymbol(value)?.declarations);
    return !isNil(declaration) &&
      ts.isVariableDeclaration(declaration) &&
      ts.isVariableDeclarationList(declaration.parent) &&
      (declaration.parent.flags & ts.NodeFlags.Const) !== 0 &&
      !isNil(index.filePath(declaration)) &&
      stable(value)
      ? declaration.initializer
      : undefined;
  };
  const namedCallback = (value: ts.Expression) => {
    if (!ts.isIdentifier(value) || !stable(value)) return undefined;
    const target = index.resolveFunction(value);
    if (
      isNil(target) ||
      ts.isConstructorDeclaration(target.node) ||
      isNil(index.filePath(target.node))
    )
      return undefined;
    const declaration = target.node;
    const name = ts.isFunctionDeclaration(declaration)
      ? declaration.name
      : ts.isVariableDeclaration(declaration.parent)
        ? declaration.parent.name
        : undefined;
    return !isNil(name) && ts.isIdentifier(name) && !stable(name)
      ? undefined
      : target;
  };

  const methodSignature = (call: ts.CallExpression) => {
    const callee = call.expression;
    if (!ts.isPropertyAccessExpression(callee) || !ts.isIdentifier(callee.name))
      return undefined;
    const signature = checker.getResolvedSignature(call)?.declaration;
    const declarations = provenance.declarations(callee.name);
    if (
      isNil(signature) ||
      declarations.length === 0 ||
      ![signature, ...declarations].every(fromClassic)
    )
      return undefined;
    if (
      !ts.isMethodSignature(signature) ||
      !ts.isInterfaceDeclaration(signature.parent) ||
      !/^_?Zod/u.test(signature.parent.name.text)
    )
      return undefined;
    return callee;
  };

  const shapeMember = (
    origin: Construction,
    key: string,
  ): ts.Expression | undefined => {
    if (origin.name === 'object' || origin.name === 'extend') {
      const argument = origin.call.arguments[0];
      if (isNil(argument)) return undefined;
      const member = readObjectLiteralMember(unwrapExpression(argument), key);
      if (isNil(member)) return undefined;
      if (member.kind === 'bound') return member.expression;
      return !isNil(origin.receiver) && origin.name === 'extend'
        ? shapeMember(origin.receiver, key)
        : undefined;
    }
    return (origin.name === 'refine' || origin.name === 'superRefine') &&
      !isNil(origin.receiver)
      ? shapeMember(origin.receiver, key)
      : undefined;
  };

  const fromObject = (origin: Construction): boolean =>
    origin.name === 'object'
      ? !isNil(origin.call.arguments[0]) &&
        ts.isObjectLiteralExpression(unwrapExpression(origin.call.arguments[0]))
      : ['extend', 'refine', 'superRefine'].includes(origin.name) &&
        !isNil(origin.receiver) &&
        fromObject(origin.receiver);

  /** 構築に渡した callback が、その場の関数か、たどれる自作の関数か。 */
  const callbackArgument = (
    argument: ts.Expression,
    call: ts.CallExpression,
    validation: boolean,
  ) =>
    ts.isArrowFunction(argument) ||
    ts.isFunctionExpression(argument) ||
    (validation
      ? !isNil(namedCallback(argument))
      : ts.isIdentifier(argument) &&
        index.resolveFunction(argument)?.node.getSourceFile() ===
          call.getSourceFile());

  /** `.check(...)` の引数が、zod の classic の `z.refine(cb, params)`・`z.superRefine(cb)` の構築なら、その呼び出しを返す。 */
  const checkFactory = (
    input: ts.Expression,
    owner: ts.CallExpression,
    validation: boolean,
  ) => {
    const value = unwrapExpression(input);
    if (
      !ts.isCallExpression(value) ||
      value.questionDotToken ||
      value.arguments.some(ts.isSpreadElement)
    )
      return undefined;
    const callee = value.expression;
    if (
      !ts.isPropertyAccessExpression(callee) ||
      callee.questionDotToken ||
      !ts.isIdentifier(callee.expression) ||
      !checkFactories.has(callee.name.text) ||
      !safeNamespace(callee.expression)
    )
      return undefined;
    const signature = checker.getResolvedSignature(value)?.declaration;
    const declarations = provenance.declarations(callee.name);
    const callback = value.arguments[0];
    return !isNil(signature) &&
      ts.isFunctionDeclaration(signature) &&
      declarations.length > 0 &&
      [signature, ...declarations].every(fromClassic) &&
      !isNil(callback) &&
      callbackArgument(callback, owner, validation)
      ? value
      : undefined;
  };

  const readSchema = (
    input: ts.Expression,
    depth: number,
    validation = false,
    allowFactory = false,
  ): Construction | undefined => {
    if (depth <= 0) return undefined;
    const value = unwrapExpression(input);
    if (ts.isIdentifier(value)) {
      const initial = schemaInitializer(value);
      return !isNil(initial) && ts.isCallExpression(unwrapExpression(initial))
        ? readSchema(initial, depth - 1, validation)
        : undefined;
    }
    if (ts.isPropertyAccessExpression(value) && !value.questionDotToken) {
      const shape = value.expression;
      if (
        !ts.isPropertyAccessExpression(shape) ||
        shape.questionDotToken ||
        shape.name.text !== 'shape' ||
        !ts.isIdentifier(shape.expression)
      )
        return undefined;
      const origin = readSchema(shape.expression, depth - 1, validation);
      if (isNil(origin) || !fromObject(origin)) return undefined;
      const member = shapeMember(origin, value.name.text);
      return isNil(member)
        ? undefined
        : readSchema(member, depth - 1, validation);
    }
    if (
      !ts.isCallExpression(value) ||
      value.questionDotToken ||
      value.arguments.some(ts.isSpreadElement)
    )
      return undefined;
    const callee = value.expression;
    if (ts.isPropertyAccessExpression(callee) && !callee.questionDotToken) {
      const name = callee.name.text;
      if (!constructors.has(name) && !modifiers.has(name)) return undefined;
      const signature = checker.getResolvedSignature(value)?.declaration;
      const declarations = provenance.declarations(callee.name);
      if (
        constructors.has(name) &&
        !isNil(signature) &&
        ts.isFunctionDeclaration(signature) &&
        declarations.length > 0
      ) {
        if (
          ts.isIdentifier(callee.expression) &&
          [signature, ...declarations].every(fromClassic) &&
          safeNamespace(callee.expression)
        )
          return { call: value, name };
        // coerce の数値構築も、検証時にたどる schema の出所として確認する。
        const namespace = callee.expression;
        if (
          validation &&
          name === 'number' &&
          ts.isPropertyAccessExpression(namespace) &&
          !namespace.questionDotToken &&
          namespace.name.text === 'coerce' &&
          ts.isIdentifier(namespace.expression) &&
          safeNamespace(namespace.expression) &&
          [signature, ...declarations].every((node) =>
            coerce.test(node.getSourceFile().fileName.replaceAll('\\', '/')),
          )
        )
          return { call: value, name };
      }
      if (!modifiers.has(name) || isNil(methodSignature(value)))
        return undefined;
      const receiver = readSchema(callee.expression, depth - 1, validation);
      if (isNil(receiver)) return undefined;
      const argument = value.arguments[0];
      if (
        (name === 'pipe' || name === 'or') &&
        (isNil(argument) ||
          value.arguments.length !== 1 ||
          (!ts.isIdentifier(unwrapExpression(argument)) &&
            !ts.isCallExpression(unwrapExpression(argument))) ||
          isNil(readSchema(argument, depth - 1, validation)))
      )
        return undefined;
      if (
        validationCallbacks.has(name) &&
        (isNil(argument) || !callbackArgument(argument, value, validation))
      )
        return undefined;
      if (
        name === 'check' &&
        (value.arguments.length === 0 ||
          !value.arguments.every(
            (check) => !isNil(checkFactory(check, value, validation)),
          ))
      )
        return undefined;
      return { call: value, name, receiver };
    }
    // object のフィールド等に使う、単一の構築式を返すプロジェクト内の関数をたどる。
    if (validation && allowFactory) {
      const factory = namedCallback(callee);
      if (
        !isNil(factory) &&
        ts.isArrowFunction(factory.node) &&
        !ts.isBlock(factory.node.body) &&
        !factory.node.modifiers?.some(
          (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
        )
      )
        return readSchema(factory.node.body, depth - 1, validation);
    }
    return undefined;
  };

  const isValidation = (call: ts.CallExpression) => {
    const callee = call.expression;
    if (
      !ts.isPropertyAccessExpression(callee) ||
      !validationMethods.has(callee.name.text)
    )
      return false;
    // 受け手が構築の呼び出し式でも、zod の検証であることに変わりはない。
    return !isNil(methodSignature(call));
  };

  const isAddIssue = (call: ts.CallExpression) => {
    const callee = call.expression;
    if (
      call.questionDotToken ||
      call.arguments.some(ts.isSpreadElement) ||
      !ts.isPropertyAccessExpression(callee) ||
      callee.questionDotToken ||
      callee.name.text !== 'addIssue' ||
      !ts.isIdentifier(callee.expression) ||
      !stable(callee.expression)
    )
      return false;
    const signature = checker.getResolvedSignature(call)?.declaration;
    const declarations = provenance.declarations(callee.name);
    if (
      isNil(signature) ||
      declarations.length === 0 ||
      ![signature, ...declarations].every(fromRefinementCtx)
    )
      return false;
    const parameter = trustedCalls.rawDeclaration(callee.expression);
    if (isNil(parameter) || !ts.isParameter(parameter)) return false;
    const callback = parameter.parent;
    if (
      (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) ||
      callback.parameters[1] !== parameter
    )
      return false;
    const parent = callback.parent;
    if (!ts.isCallExpression(parent) || parent.arguments[0] !== callback)
      return false;
    const origin = readSchema(parent, MAX_ALIAS_DEPTH);
    return (
      !isNil(origin) &&
      (origin.name === 'refine' || origin.name === 'superRefine')
    );
  };

  /** 引数が、検証のときに実行されうる関数を値として運ぶか（params の object の中も見る）。 */
  const carriesFunction = (argument: ts.Expression): boolean => {
    const value = unwrapExpression(argument);
    if (checker.getTypeAtLocation(value).getCallSignatures().length > 0)
      return true;
    if (ts.isObjectLiteralExpression(value))
      return value.properties.some((property) =>
        ts.isPropertyAssignment(property)
          ? carriesFunction(property.initializer)
          : ts.isShorthandPropertyAssignment(property)
            ? carriesFunction(property.name)
            : true,
      );
    if (ts.isArrayLiteralExpression(value))
      return value.elements.some(carriesFunction);
    if (ts.isConditionalExpression(value))
      return (
        carriesFunction(value.whenTrue) || carriesFunction(value.whenFalse)
      );
    // ほかの式は型で見る。合併型は、どれか1つでも関数を運べば運ぶとみなす。
    // 省略できるプロパティの型も `関数 | undefined` の合併型になるので、分けて見る。
    const callable = (type: ts.Type): boolean =>
      type.getCallSignatures().length > 0 ||
      (type.isUnion() && type.types.some(callable));
    const typeCarries = (type: ts.Type): boolean =>
      type.getCallSignatures().length > 0 ||
      (type.isUnion()
        ? type.types.some(typeCarries)
        : type.getProperties().some((property) => {
            const declarations = property.declarations ?? [];
            return (
              !declarations.every((declaration) =>
                program.isSourceFileDefaultLibrary(declaration.getSourceFile()),
              ) && callable(checker.getTypeOfSymbolAtLocation(property, value))
            );
          }));
    return typeCarries(checker.getTypeAtLocation(value));
  };

  /** 構築の中に保存した callback を漏れなく調べ、全て確定してから辺を返す。 */
  const validationTargets = (
    call: ts.CallExpression,
  ): readonly FunctionRecord[] | undefined => {
    const callee = methodSignature(call);
    if (
      isNil(callee) ||
      callee.questionDotToken ||
      call.questionDotToken ||
      call.arguments.some(ts.isSpreadElement)
    )
      return undefined;
    const receiver = unwrapExpression(callee.expression);
    const targets = new Set<FunctionRecord>();
    const active = new Set<ts.CallExpression>();
    const confirmed = new Set<ts.CallExpression>();
    const inspectCallback = (argument: ts.Expression): boolean => {
      if (ts.isIdentifier(argument)) {
        const target = namedCallback(argument);
        if (isNil(target)) return false;
        targets.add(target);
        return true;
      }
      if (!ts.isArrowFunction(argument) && !ts.isFunctionExpression(argument))
        return false;
      const visit = (node: ts.Node): true | undefined => {
        // 値として渡した自作の関数（`every(check)` など）も、検証のときに実行されうる。
        if (
          ts.isIdentifier(node) &&
          !(
            ts.isPropertyAccessExpression(node.parent) &&
            node.parent.name === node
          )
        ) {
          const target = index.resolveFunction(node);
          if (!isNil(target) && !isNil(index.filePath(target.node)))
            targets.add(target);
        }
        if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
          const target = index.resolveFunction(node.expression);
          if (!isNil(target)) targets.add(target);
          else if (ts.isCallExpression(node)) {
            const nested = read(node);
            if (!isNil(nested)) {
              for (const item of nested) targets.add(item);
            } else if (
              isValidation(node) ||
              (isNil(trustedCalls.trustedKind(node)) &&
                !(
                  allowExternal &&
                  provenance.externalImplementation(node.expression)
                ))
            )
              return true;
          } else if (
            !allowExternal ||
            !provenance.externalImplementation(node.expression)
          )
            return true;
        }
        return ts.forEachChild(node, visit);
      };
      return !visit(argument.body);
    };
    const collect = (origin: Construction, depth: number): boolean => {
      if (depth <= 0 || active.has(origin.call)) return false;
      if (confirmed.has(origin.call)) return true;
      active.add(origin.call);
      const walk = () => {
        const { name, call: construction, receiver: previous } = origin;
        if (!isNil(previous) && !collect(previous, depth - 1)) return false;
        const argument = construction.arguments[0];
        const collectSchema = (expression: ts.Expression) => {
          const child = readSchema(expression, depth - 1, true, true);
          return !isNil(child) && collect(child, depth - 1);
        };
        if (validationCallbacks.has(name))
          return (
            !isNil(argument) &&
            inspectCallback(argument) &&
            !construction.arguments.slice(1).some(carriesFunction)
          );
        if (name === 'check')
          return construction.arguments.every((check) => {
            const factory = checkFactory(check, construction, true);
            const callback = factory?.arguments[0];
            return (
              !isNil(factory) &&
              !isNil(callback) &&
              inspectCallback(callback) &&
              !factory.arguments.slice(1).some(carriesFunction)
            );
          });
        // 構築の2つ目以降の引数（params）の関数も検証時に実行されるので、ほかの構築と同じく拒む。
        if (
          ['pipe', 'or', 'array', 'union', 'object', 'extend'].includes(name) &&
          construction.arguments.slice(1).some(carriesFunction)
        )
          return false;
        if (['pipe', 'or', 'array'].includes(name))
          return !isNil(argument) && collectSchema(argument);
        if (name === 'union') {
          const value = isNil(argument)
            ? undefined
            : unwrapExpression(argument);
          return (
            !isNil(value) &&
            ts.isArrayLiteralExpression(value) &&
            value.elements.every(
              (element) =>
                !ts.isSpreadElement(element) && collectSchema(element),
            )
          );
        }
        if (name === 'object' || name === 'extend') {
          const value = isNil(argument)
            ? undefined
            : unwrapExpression(argument);
          if (isNil(value)) return false;
          // extend(X.shape) は、証明済みの object の schema X の構築をすべてたどる。
          if (
            name === 'extend' &&
            ts.isPropertyAccessExpression(value) &&
            !value.questionDotToken &&
            value.name.text === 'shape' &&
            ts.isIdentifier(value.expression)
          ) {
            const shape = readSchema(value.expression, depth - 1, true, true);
            return (
              !isNil(shape) && fromObject(shape) && collect(shape, depth - 1)
            );
          }
          const collectShape = (
            shape: ts.ObjectLiteralExpression,
            remaining: number,
          ): boolean =>
            remaining > 0 &&
            shape.properties.every((property) => {
              // 展開は、書き換えの無い同じプロジェクトの const の object literal に限る。
              if (ts.isSpreadAssignment(property)) {
                const spread = unwrapExpression(property.expression);
                const initial = ts.isIdentifier(spread)
                  ? schemaInitializer(spread)
                  : undefined;
                const literal = isNil(initial)
                  ? undefined
                  : unwrapExpression(initial);
                return (
                  !isNil(literal) &&
                  ts.isObjectLiteralExpression(literal) &&
                  collectShape(literal, remaining - 1)
                );
              }
              // 上書きの順は問わず、書いた値をすべてたどる（展開と並んでいても読む）。
              if (isNil(trustedCalls.staticName(property.name))) return false;
              if (ts.isPropertyAssignment(property))
                return collectSchema(property.initializer);
              return (
                ts.isShorthandPropertyAssignment(property) &&
                isNil(property.objectAssignmentInitializer) &&
                collectSchema(property.name)
              );
            });
          return (
            ts.isObjectLiteralExpression(value) && collectShape(value, depth)
          );
        }
        // default / catch に渡された関数や params の中の関数は検証時に実行されるため、未対応として残す。
        return (
          name === 'instanceof' || !construction.arguments.some(carriesFunction)
        );
      };
      const proven = walk();
      active.delete(origin.call);
      if (proven) confirmed.add(origin.call);
      return proven;
    };
    const origin = readSchema(receiver, MAX_ALIAS_DEPTH, true);
    return !isNil(origin) && collect(origin, MAX_ALIAS_DEPTH)
      ? [...targets]
      : undefined;
  };

  const read = (
    call: ts.CallExpression,
  ): readonly FunctionRecord[] | undefined => {
    if (activeCalls.has(call) || activeCalls.size >= MAX_ALIAS_DEPTH)
      return undefined;
    if (!results.has(call)) {
      activeCalls.add(call);
      const result = isValidation(call)
        ? validationTargets(call)
        : isAddIssue(call) || !isNil(readSchema(call, MAX_ALIAS_DEPTH))
          ? []
          : undefined;
      activeCalls.delete(call);
      results.set(call, result);
    }
    return results.get(call);
  };
  return { read, isValidation };
};
