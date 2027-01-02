import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { DYNAMIC_ROUTE_SEGMENT } from './routes';
import { createTrustedCalls } from './trustedCalls';
import { isWritten } from './writeTargets';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

const MAX_CALL_DEPTH = 3;
const MAX_PATHS = 8;

type Value = {
  expression: ts.Expression;
  bindings?: ReadonlyMap<ts.Declaration, Value>;
};
type ResolveArgument = (expression: ts.Expression) => ts.Expression;

const constInitializer = (declaration: ts.Declaration) =>
  ts.isVariableDeclaration(declaration) &&
  ts.isVariableDeclarationList(declaration.parent) &&
  (declaration.parent.flags & ts.NodeFlags.Const) !== 0
    ? declaration.initializer
    : undefined;

const exits = (statement: ts.Statement): boolean =>
  ts.isReturnStatement(statement) ||
  ts.isThrowStatement(statement) ||
  (ts.isBlock(statement) && statement.statements.some(exits)) ||
  (ts.isIfStatement(statement) &&
    !isNil(statement.elseStatement) &&
    exits(statement.thenStatement) &&
    exits(statement.elseStatement));

/** 条件式は、両側を別々の return と同じに扱う。 */
const branches = (expression: ts.Expression): ts.Expression[] => {
  const value = unwrapExpression(expression);
  return ts.isConditionalExpression(value)
    ? [...branches(value.whenTrue), ...branches(value.whenFalse)]
    : [value];
};

/** 関数自身の全 return を集める。値を返さない return も失敗として扱う。 */
const returns = (body: ts.ConciseBody) => {
  if (!ts.isBlock(body)) return branches(body);
  if (!exits(body)) return [];
  const expressions: ts.Expression[] = [];
  let hasEmptyReturn = false;
  const visit = (node: ts.Node) => {
    if (ts.isReturnStatement(node)) {
      if (isNil(node.expression)) hasEmptyReturn = true;
      else expressions.push(...branches(node.expression));
    } else if (!ts.isFunctionLike(node)) ts.forEachChild(node, visit);
  };
  visit(body);
  return hasEmptyReturn ? [] : expressions;
};

/** 空文字か、必ず ? で始まるクエリだけを pathname から除外できる。 */
const isQuerySuffix = (type: ts.Type) => {
  const parts = type.isUnion() ? type.types : [type];
  return parts.every((part) => {
    if (part.isStringLiteral()) return part.value === '';
    if ((part.flags & ts.TypeFlags.TemplateLiteral) === 0) return false;
    const template = part as ts.TemplateLiteralType;
    return (
      template.texts.length === 2 &&
      template.texts[0] === '?' &&
      template.texts[1] === '' &&
      template.types[0]?.flags === ts.TypeFlags.String
    );
  });
};

/** 行き先のホストまで決まっている、外のサイトの URL。 */
export const isExternalUrl = (value: string) => {
  const [, host] = /^https?:\/\/([^/?#]+)[/?#]/iu.exec(value) ?? [];
  return !isNil(host) && !host.includes(DYNAMIC_ROUTE_SEGMENT);
};

const pathname = (value: string) => {
  const path = value.split('?')[0] ?? '';
  return path.startsWith('/') &&
    !path.startsWith('//') &&
    !/[[\]#\\]/u.test(path) &&
    path
      .split('/')
      .every(
        (segment) =>
          !segment.includes(DYNAMIC_ROUTE_SEGMENT) ||
          segment === DYNAMIC_ROUTE_SEGMENT,
      )
    ? path
    : undefined;
};

const destination = (value: string) =>
  isExternalUrl(value) ? value : pathname(value);

/** 同一プロジェクトの変更されない href 関数を呼出ごとに評価する。 */
export const createHrefFunctionReader = (
  context: SourceContext,
  index: SourceIndex,
  { allowUnion = false } = {},
) => {
  const { checker } = context;
  const { isPackageExport } = createTrustedCalls(context, index);
  const limit = allowUnion ? MAX_PATHS : 1;
  const symbolOf = (node: ts.Node) => {
    let symbol = index.valueSymbol(node);
    const seen = new Set<ts.Symbol>();
    while (!isNil(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0) {
      if (
        seen.has(symbol) ||
        symbol.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)
      )
        return undefined;
      seen.add(symbol);
      symbol = checker.getImmediateAliasedSymbol(symbol);
    }
    return symbol;
  };
  const declarationOf = (node: ts.Node) => {
    const declarations = symbolOf(node)?.declarations;
    return declarations?.length === 1 ? declarations[0] : undefined;
  };
  let written: Set<ts.Declaration> | undefined;
  const isReassigned = (declaration: ts.Declaration) => {
    if (isNil(written)) {
      const targets = new Set<ts.Declaration>();
      const visit = (node: ts.Node) => {
        if (
          (ts.isIdentifier(node) || ts.isShorthandPropertyAssignment(node)) &&
          isWritten(node)
        ) {
          const target = declarationOf(
            ts.isShorthandPropertyAssignment(node) ? node.name : node,
          );
          if (!isNil(target)) targets.add(target);
        }
        ts.forEachChild(node, visit);
      };
      for (const { sourceFile } of context.files) visit(sourceFile);
      written = targets;
    }
    return written.has(declaration);
  };

  const evaluate = (
    input: ts.Expression,
    resolveArgument?: ResolveArgument,
  ) => {
    const active = new Set<ts.Declaration>();
    const substitute = (value: Value): Value => {
      const expression = unwrapExpression(value.expression);
      if (isNil(value.bindings))
        return {
          expression: unwrapExpression(
            resolveArgument?.(expression) ?? expression,
          ),
        };
      const declaration = ts.isIdentifier(expression)
        ? declarationOf(expression)
        : undefined;
      const argument = isNil(declaration)
        ? undefined
        : value.bindings.get(declaration);
      return isNil(argument) ? { ...value, expression } : substitute(argument);
    };
    const typeOf = (value: Value) =>
      checker.getTypeAtLocation(substitute(value).expression);
    /** 呼び出し側の別名をたどる前の式。使う場所での型の絞り込みが残る。 */
    const usage = (value: Value): ts.Expression => {
      const expression = unwrapExpression(value.expression);
      const declaration =
        !isNil(value.bindings) && ts.isIdentifier(expression)
          ? declarationOf(expression)
          : undefined;
      const argument = isNil(declaration)
        ? undefined
        : value.bindings?.get(declaration);
      return isNil(argument) ? expression : usage(argument);
    };

    /** 式の型が取りうる値。決まらなければ undefined。 */
    const typeValues = (expression: ts.Expression, allowSegment: boolean) => {
      const type = checker.getTypeAtLocation(expression);
      const parts = type.isUnion() ? type.types : [type];
      if (
        parts.length <= limit &&
        parts.every((part): part is ts.StringLiteralType =>
          part.isStringLiteral(),
        )
      )
        return parts.map((part) => part.value);
      if (type.isNumberLiteral()) return [String(type.value)];
      if (
        allowSegment &&
        (type.flags === ts.TypeFlags.String ||
          type.flags === ts.TypeFlags.Number)
      )
        return [DYNAMIC_ROUTE_SEGMENT];
      return undefined;
    };

    // 別名をたどった先と使う場所の型は、どちらもその場所で取りうる値を覆うので、決まった方を使う。
    const literalValues = (value: Value, allowSegment: boolean) => {
      const { expression } = substitute(value);
      if (ts.isStringLiteralLike(expression) || ts.isNumericLiteral(expression))
        return [expression.text];
      const used = usage(value);
      return (
        typeValues(expression, allowSegment) ??
        (used === expression ? undefined : typeValues(used, allowSegment))
      );
    };

    const templatePaths = (template: ts.TemplateExpression, value: Value) => {
      let paths = [template.head.text];
      for (const [position, span] of template.templateSpans.entries()) {
        if (paths.every((path) => path.includes('?'))) break;
        const argument = { ...value, expression: span.expression };
        if (
          position === template.templateSpans.length - 1 &&
          span.literal.text === '' &&
          isQuerySuffix(typeOf(argument))
        )
          break;
        const segments = literalValues(argument, true);
        if (isNil(segments)) return undefined;
        paths = [
          ...new Set(
            paths.flatMap((path) =>
              segments.map(
                (segment) => `${path}${segment}${span.literal.text}`,
              ),
            ),
          ),
        ];
        if (paths.length > limit) return undefined;
      }
      return paths;
    };

    const serializerPaths = (call: ts.CallExpression, value: Value) => {
      const argument = call.arguments[0];
      if (isNil(argument)) return undefined;
      const selected = substitute({ ...value, expression: argument });
      return ts.isTemplateExpression(selected.expression)
        ? templatePaths(selected.expression, selected)
        : literalValues(selected, false);
    };
    const isSerializerFactory = (value: ts.Node): boolean =>
      ts.isCallExpression(value) &&
      isNil(value.questionDotToken) &&
      !value.arguments.some(ts.isSpreadElement) &&
      isPackageExport(value.expression, 'nuqs', 'createSerializer');

    const callPaths = (value: Value, depth: number): string[] | undefined => {
      const call = unwrapExpression(value.expression);
      if (
        depth > MAX_CALL_DEPTH ||
        !ts.isCallExpression(call) ||
        !isNil(call.questionDotToken) ||
        call.arguments.some(ts.isSpreadElement)
      )
        return undefined;
      const callee = unwrapExpression(call.expression);
      if (isSerializerFactory(callee)) return serializerPaths(call, value);
      if (!ts.isIdentifier(callee)) return undefined;
      const declaration = declarationOf(callee);
      if (
        isNil(declaration) ||
        isNil(index.filePath(declaration)) ||
        active.has(declaration) ||
        isReassigned(declaration)
      )
        return undefined;
      const initializer = constInitializer(declaration);
      const fn = ts.isFunctionDeclaration(declaration)
        ? declaration
        : isNil(initializer)
          ? undefined
          : unwrapExpression(initializer);
      if (isNil(fn)) return undefined;
      if (isSerializerFactory(fn)) return serializerPaths(call, value);
      if (
        (!ts.isFunctionDeclaration(fn) &&
          !ts.isArrowFunction(fn) &&
          !ts.isFunctionExpression(fn)) ||
        isNil(fn.body) ||
        ('asteriskToken' in fn && !isNil(fn.asteriskToken)) ||
        fn.modifiers?.some(
          (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
        ) ||
        fn.parameters.some(
          (parameter) =>
            !ts.isIdentifier(parameter.name) ||
            !isNil(parameter.dotDotDotToken) ||
            isReassigned(parameter),
        )
      )
        return undefined;
      const bindings = new Map<ts.Declaration, Value>();
      for (const [position, parameter] of fn.parameters.entries()) {
        const argument = call.arguments[position];
        if (!isNil(argument))
          bindings.set(parameter, { ...value, expression: argument });
        else if (!isNil(parameter.initializer))
          bindings.set(parameter, {
            expression: parameter.initializer,
            bindings: new Map(bindings),
          });
        else return undefined;
      }
      active.add(declaration);
      try {
        const paths = new Set<string>();
        for (const result of returns(fn.body)) {
          const expression = unwrapExpression(result);
          const returned = { expression, bindings };
          const values = ts.isStringLiteralLike(expression)
            ? [expression.text]
            : ts.isTemplateExpression(expression)
              ? templatePaths(expression, returned)
              : callPaths(returned, depth + 1);
          if (isNil(values)) return undefined;
          for (const value of values) {
            const path = destination(value);
            if (isNil(path)) return undefined;
            paths.add(path);
          }
          if (paths.size > limit) return undefined;
        }
        return paths.size > 0 ? [...paths] : undefined;
      } finally {
        active.delete(declaration);
      }
    };

    const paths = callPaths({ expression: input }, 1);
    if (isNil(paths)) return undefined;
    const result = paths.map(destination);
    return result.every((path): path is string => !isNil(path))
      ? [...new Set(result)]
      : undefined;
  };
  return evaluate;
};
