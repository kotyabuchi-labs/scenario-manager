import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { isAssignment, isWritten } from './writeTargets';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

const MAX_RETURN_DEPTH = 4;
// 正規の getCloudflareContext の呼び出しは、同じ実行環境を指す。
type Origin = readonly [] | readonly ['env'] | readonly ['env', string];
type BindingMutations = { env: boolean; bindings: Set<string> };
const mutationsByProgram = new WeakMap<ts.Program, BindingMutations>();

type BindingChecks = {
  bindingInfo: (
    value: ts.Expression,
  ) => { binding: ts.BindingElement; initialized: ts.Expression } | undefined;
  constValue: (node: ts.Node | undefined) => ts.Expression | undefined;
  declarations: (node: ts.Node) => readonly ts.Declaration[];
  isContextCall: (call: ts.CallExpression, tracingWrite?: boolean) => boolean;
  isReassigned: (value: ts.Expression) => boolean;
  isProjectReassigned: (declaration: ts.Declaration) => boolean;
  isBindingDeclaration: (node: ts.Declaration) => boolean;
  isReadOnlyCall: (call: ts.CallExpression) => boolean;
  sole: <T>(values: readonly T[] | undefined) => T | undefined;
  staticName: (name: ts.Node | undefined) => string | undefined;
};

/** 正規の Cloudflare env のプロパティを、書き換えや外部への受け渡しも含めて確認する。 */
export const createCloudflareBindings = (
  { checker, files, program }: SourceContext,
  index: SourceIndex,
  checks: BindingChecks,
) => {
  const isOpaqueType = (type: ts.Type) =>
    (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0;
  const isBindingType = (type: ts.Type): boolean => {
    if (type.isUnion() || type.isIntersection())
      return type.types.some(isBindingType);
    const origins = type.getSymbol()?.declarations ?? [];
    return origins.length > 0 && origins.every(checks.isBindingDeclaration);
  };
  const hasBinding = (type: ts.Type, location: ts.Node) =>
    isBindingType(type) ||
    type
      .getProperties()
      .some((property) =>
        isBindingType(checker.getTypeOfSymbolAtLocation(property, location)),
      );
  const unwrap = (
    input: ts.Expression,
    strict: boolean,
  ): ts.Expression | undefined => {
    if (!strict) return unwrapExpression(input);
    let value = input;
    for (;;) {
      const type = checker.getTypeAtLocation(value);
      if (isOpaqueType(type) || ts.isOptionalChain(value)) return undefined;
      if (ts.isAsExpression(value) || ts.isTypeAssertionExpression(value)) {
        const original = checker.getTypeAtLocation(value.expression);
        if (
          isOpaqueType(original) ||
          (type !== original &&
            !(
              hasBinding(type, value) && hasBinding(original, value.expression)
            ))
        )
          return undefined;
        value = value.expression;
      } else if (
        ts.isParenthesizedExpression(value) ||
        ts.isNonNullExpression(value)
      )
        value = value.expression;
      else return value;
    }
  };
  const localDeclaration = (value: ts.Identifier, strict: boolean) => {
    let declarations = checks.declarations(value);
    if (ts.isShorthandPropertyAssignment(value.parent)) {
      const reference = index.valueSymbol(value);
      const symbol =
        !isNil(reference) && (reference.flags & ts.SymbolFlags.Alias) !== 0
          ? checker.getAliasedSymbol(reference)
          : reference;
      declarations = symbol?.declarations ?? [];
    }
    const declaration = checks.sole(declarations);
    return !isNil(declaration) &&
      !isNil(index.filePath(declaration)) &&
      (!strict ||
        (!checks.isReassigned(value) &&
          !checks.isProjectReassigned(declaration)))
      ? declaration
      : undefined;
  };
  const initializer = (declaration: ts.Declaration, strict: boolean) => {
    if (strict) return checks.constValue(declaration);
    return ts.isVariableDeclaration(declaration)
      ? declaration.initializer
      : undefined;
  };
  const localFunction = (
    input: ts.Expression,
    strict: boolean,
    seen: Set<ts.Node>,
  ):
    | ts.FunctionDeclaration
    | ts.ArrowFunction
    | ts.FunctionExpression
    | undefined => {
    const value = unwrap(input, strict);
    if (isNil(value) || !ts.isIdentifier(value)) return undefined;
    const declaration = localDeclaration(value, strict);
    if (isNil(declaration) || seen.has(declaration)) return undefined;
    seen.add(declaration);
    if (ts.isFunctionDeclaration(declaration)) return declaration;
    const initial = initializer(declaration, strict);
    if (isNil(initial)) return undefined;
    const fn = unwrap(initial, strict);
    if (isNil(fn)) return undefined;
    if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) return fn;
    return localFunction(fn, strict, seen);
  };
  const bindingInitializer = (
    declaration: ts.BindingElement,
    strict: boolean,
  ) => {
    if (
      !ts.isIdentifier(declaration.name) ||
      !ts.isObjectBindingPattern(declaration.parent) ||
      declaration.dotDotDotToken ||
      declaration.initializer
    )
      return undefined;
    if (strict) return checks.bindingInfo(declaration.name)?.initialized;
    const parent = declaration.parent.parent;
    return ts.isVariableDeclaration(parent) ? parent.initializer : undefined;
  };
  const memberOrigins = (origins: readonly Origin[], name: string): Origin[] =>
    origins.flatMap((origin): Origin[] => {
      if (origin.length === 0 && name === 'env') return [['env']];
      if (origin.length === 1) return [['env', name]];
      return [];
    });
  /** 変更箇所の探索では再代入や型アサーションがあっても元の環境への参照を見失わない。 */
  const originsOf = (
    input: ts.Expression,
    strict: boolean,
    depth: number,
    seen: Set<ts.Node>,
  ): Origin[] => {
    const value = unwrap(input, strict);
    if (isNil(value) || seen.has(value)) return [];
    seen.add(value);
    if (
      ts.isPropertyAccessExpression(value) ||
      ts.isElementAccessExpression(value)
    ) {
      if (!strict && ts.isPropertyAccessExpression(value)) {
        const declaration = checks.sole(checks.declarations(value.name));
        if (
          !isNil(declaration) &&
          (ts.isVariableDeclaration(declaration) ||
            ts.isBindingElement(declaration)) &&
          ts.isIdentifier(declaration.name) &&
          !isNil(index.filePath(declaration))
        )
          return originsOf(declaration.name, strict, depth, seen);
      }
      const origins = originsOf(value.expression, strict, depth, seen);
      const name = ts.isPropertyAccessExpression(value)
        ? value.name.text
        : ts.isStringLiteralLike(value.argumentExpression)
          ? value.argumentExpression.text
          : undefined;
      if (isNil(name)) return strict ? [] : origins;
      const members = memberOrigins(origins, name);
      if (
        strict &&
        members.some((origin) => origin.length === 2) &&
        !isBindingType(checker.getTypeAtLocation(value))
      )
        return [];
      return strict && members.length !== origins.length ? [] : members;
    }
    if (ts.isIdentifier(value)) {
      const declaration = localDeclaration(value, strict);
      if (isNil(declaration) || seen.has(declaration)) return [];
      seen.add(declaration);
      if (ts.isBindingElement(declaration)) {
        const initial = bindingInitializer(declaration, strict);
        const name = checks.staticName(
          declaration.propertyName ?? declaration.name,
        );
        if (isNil(initial) || isNil(name)) return [];
        const origins = originsOf(initial, strict, depth, seen);
        if (
          strict &&
          (name !== 'env' || origins.some((origin) => origin.length !== 0))
        )
          return [];
        const members = memberOrigins(origins, name);
        return strict && members.length !== origins.length ? [] : members;
      }
      const initial = initializer(declaration, strict);
      return isNil(initial) ? [] : originsOf(initial, strict, depth, seen);
    }
    if (
      !ts.isCallExpression(value) ||
      (strict && value.arguments.some(ts.isSpreadElement))
    )
      return [];
    if (checks.isContextCall(value, !strict)) return [[]];
    if (depth >= MAX_RETURN_DEPTH) return [];
    const fn = localFunction(value.expression, strict, seen);
    if (
      isNil(fn) ||
      isNil(fn.body) ||
      fn.asteriskToken ||
      fn.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
      )
    )
      return [];
    if (!ts.isBlock(fn.body)) {
      const origins = originsOf(fn.body, strict, depth + 1, seen);
      return strict && origins.some((origin) => origin.length !== 2)
        ? []
        : origins;
    }
    const returns: ts.ReturnStatement[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isReturnStatement(node)) returns.push(node);
      else if (!ts.isFunctionLike(node)) ts.forEachChild(node, visit);
    };
    visit(fn.body);
    const results = returns.map((statement) =>
      isNil(statement.expression)
        ? []
        : originsOf(statement.expression, strict, depth + 1, new Set(seen)),
    );
    return strict &&
      results.some(
        (origins) =>
          origins.length === 0 || origins.some((origin) => origin.length !== 2),
      )
      ? []
      : results.flat();
  };

  // 同じ export の context を根としたプロパティ名で、別の分割代入・別ファイルの参照も照合する。
  const writtenBindings = () => {
    const mutations = mutationsByProgram.get(program);
    if (!isNil(mutations)) return mutations;
    const known = { env: false, bindings: new Set<string>() };
    const origins = new WeakMap<ts.Expression, Origin[]>();
    const record = (receiver: ts.Expression, call?: ts.CallExpression) => {
      let resolved = origins.get(receiver);
      if (isNil(resolved)) {
        resolved = originsOf(receiver, false, 0, new Set());
        origins.set(receiver, resolved);
      }
      for (const origin of resolved) {
        if (origin.length === 2) {
          if (isNil(call) || !checks.isReadOnlyCall(call))
            known.bindings.add(origin[1]);
        } else known.env = true;
      }
    };
    const visit = (node: ts.Node) => {
      if (
        (ts.isPropertyAccessExpression(node) ||
          ts.isElementAccessExpression(node)) &&
        isWritten(node)
      )
        record(node.expression);
      // 後から代入された別名や object の中へ保存した値も、書き換えの供給元になりうる。
      if (ts.isBinaryExpression(node) && isAssignment(node)) record(node.right);
      if (ts.isPropertyAssignment(node)) record(node.initializer);
      if (ts.isShorthandPropertyAssignment(node)) record(node.name);
      if (ts.isArrayLiteralExpression(node)) {
        for (const element of node.elements)
          record(ts.isSpreadElement(element) ? element.expression : element);
      }
      if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
        for (const argument of node.arguments ?? [])
          record(
            ts.isSpreadElement(argument) ? argument.expression : argument,
            ts.isCallExpression(node) ? node : undefined,
          );
      }
      ts.forEachChild(node, visit);
    };
    for (const { sourceFile } of files) visit(sourceFile);
    mutationsByProgram.set(program, known);
    return known;
  };
  const isBinding = (value: ts.Expression) => {
    if (!isBindingType(checker.getTypeAtLocation(value))) return false;
    const origins = originsOf(value, true, 0, new Set());
    if (origins.length === 0) return false;
    const written = writtenBindings();
    return (
      !written.env &&
      origins.every(
        (origin) => origin.length === 2 && !written.bindings.has(origin[1]),
      )
    );
  };
  return { isBinding };
};
