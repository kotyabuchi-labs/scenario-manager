import { isNil } from 'ramda';
import ts from 'typescript';

import { inlineFunction } from './callbackTruth';
import { collectDirectCalls, directCallOf } from './localDirectCalls';
import { isWritten } from './writeTargets';

import type { SourceContext } from '../source';

type InlineFunction = ts.ArrowFunction | ts.FunctionExpression;
type LocalFunction = ts.FunctionDeclaration | InlineFunction;

// 括弧だけを外し、await のように評価を伴う式はその場の関数とみなさない。
const skipParentheses = (input: ts.Expression) => {
  let expression = input;
  while (ts.isParenthesizedExpression(expression))
    expression = expression.expression;
  return expression;
};

const outermostParentheses = (input: ts.Node) => {
  let node = input;
  while (ts.isParenthesizedExpression(node.parent)) node = node.parent;
  return node;
};

const filesByProgram = new WeakMap<ts.Program, readonly ts.SourceFile[]>();

const projectFiles = (program: ts.Program) => {
  const cached = filesByProgram.get(program);
  if (!isNil(cached)) return cached;
  const files = program
    .getSourceFiles()
    .filter(
      (file) =>
        !program.isSourceFileDefaultLibrary(file) &&
        !program.isSourceFileFromExternalLibrary(file),
    );
  filesByProgram.set(program, files);
  return files;
};

const namedImports = new WeakMap<ts.Program, Set<ts.Symbol>>();

/** 未公開の名前を指定した import も、参照先ファイルのスコープで宣言を照合する。 */
const importedSymbols = ({ checker, program }: SourceContext) => {
  const cached = namedImports.get(program);
  if (!isNil(cached)) return cached;
  const files = projectFiles(program);
  const sources = new Set(files);
  const symbols = new Set<ts.Symbol>();
  for (const file of files) {
    for (const statement of file.statements) {
      if (!ts.isImportDeclaration(statement)) continue;
      const bindings = statement.importClause?.namedBindings;
      if (isNil(bindings) || !ts.isNamedImports(bindings)) continue;
      const source = checker
        .getSymbolAtLocation(statement.moduleSpecifier)
        ?.declarations?.find(ts.isSourceFile);
      if (isNil(source) || source === file || !sources.has(source)) continue;
      for (const specifier of bindings.elements) {
        const name = specifier.propertyName ?? specifier.name;
        const symbol = checker.resolveName(
          name.text,
          source,
          ts.SymbolFlags.Value,
          true,
        );
        if (!isNil(symbol)) symbols.add(symbol);
      }
    }
  }
  namedImports.set(program, symbols);
  return symbols;
};

/** 非公開の関数への参照が、同じファイルの直接呼び出しだけなら収集する。 */
export const collectLocalDirectCalls = (
  context: SourceContext,
  fn: LocalFunction,
): readonly ts.CallExpression[] | undefined => {
  const { checker, program } = context;
  const source = fn.getSourceFile();
  const parent = outermostParentheses(fn).parent;
  const declaration = ts.isFunctionDeclaration(fn)
    ? fn
    : ts.isVariableDeclaration(parent)
      ? parent
      : undefined;
  if (isNil(declaration) || isNil(declaration.name)) return undefined;
  if (
    ts.isVariableDeclaration(declaration) &&
    (!ts.isVariableDeclarationList(declaration.parent) ||
      (declaration.parent.flags & ts.NodeFlags.Const) === 0)
  )
    return undefined;
  const { name } = declaration;
  const statement = ts.isVariableDeclaration(declaration)
    ? declaration.parent.parent
    : declaration;
  if (
    !ts.isIdentifier(name) ||
    (ts.canHaveModifiers(statement) &&
      ts
        .getModifiers(statement)
        ?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword))
  )
    return undefined;

  const symbol = checker.getSymbolAtLocation(name);
  if (
    isNil(symbol) ||
    symbol.declarations?.length !== 1 ||
    importedSymbols(context).has(symbol)
  )
    return undefined;

  const innerName = ts.isFunctionExpression(fn) ? fn.name : undefined;
  const innerSymbol = isNil(innerName)
    ? undefined
    : checker.getSymbolAtLocation(innerName);
  const referenceNames = isNil(innerName)
    ? [name.text]
    : [name.text, innerName.text];
  // module でないファイルのトップレベル宣言は別ファイルから直接参照できる。
  const otherFiles =
    !ts.isExternalModule(source) && ts.isSourceFile(statement.parent)
      ? projectFiles(program).filter((file) => file !== source)
      : undefined;
  return collectDirectCalls(
    source,
    referenceNames,
    (node) => {
      if (node === name || node === innerName) return false;
      const parent = node.parent;
      const reference = ts.isExportSpecifier(parent)
        ? checker.getExportSpecifierLocalTargetSymbol(parent)
        : ts.isShorthandPropertyAssignment(parent) && parent.name === node
          ? checker.getShorthandAssignmentValueSymbol(parent)
          : checker.getSymbolAtLocation(node);
      return (
        !isNil(reference) && (reference === symbol || reference === innerSymbol)
      );
    },
    (node) => directCallOf(outermostParentheses(node)),
    otherFiles,
  );
};

const inlineArgument = (call: ts.CallExpression, position: number) => {
  const argument = call.arguments[position];
  if (isNil(argument) || call.arguments.some(ts.isSpreadElement))
    return undefined;
  const expression = skipParentheses(argument);
  return inlineFunction(expression) ? expression : undefined;
};

/** すべての呼び出しが、指定位置にその場の関数を渡していることを確認する。 */
export const collectInlineArguments = (
  calls: readonly ts.CallExpression[],
  position: number,
): readonly InlineFunction[] | undefined => {
  if (calls.length === 0) return undefined;
  const callbacks: InlineFunction[] = [];
  for (const call of calls) {
    const callback = inlineArgument(call, position);
    if (isNil(callback)) return undefined;
    callbacks.push(callback);
  }
  return callbacks;
};

const createCallerLookup = (context: SourceContext) => {
  const { checker } = context;
  const directCalls = new WeakMap<
    LocalFunction,
    ReturnType<typeof collectLocalDirectCalls>
  >();
  const callsFor = (fn: LocalFunction) => {
    if (!directCalls.has(fn))
      directCalls.set(fn, collectLocalDirectCalls(context, fn));
    return directCalls.get(fn);
  };
  const readParameter = (parameter: ts.ParameterDeclaration) => {
    const { name, parent: fn } = parameter;
    if (
      !ts.isIdentifier(name) ||
      name.text === 'this' ||
      !isNil(parameter.dotDotDotToken) ||
      (!ts.isFunctionDeclaration(fn) && !inlineFunction(fn)) ||
      isNil(fn.body)
    )
      return undefined;

    const first = fn.parameters[0];
    // TypeScript の this 引数は呼び出し時の引数に含まれない。
    const offset =
      !isNil(first) && ts.isIdentifier(first.name) && first.name.text === 'this'
        ? 1
        : 0;
    const position = fn.parameters.indexOf(parameter) - offset;

    const symbol = checker.getSymbolAtLocation(name);
    // var などが同じ束縛を再宣言できるため、引数だけで定義された symbol を使う。
    if (isNil(symbol) || symbol.declarations?.length !== 1) return undefined;
    const hasWrite = (node: ts.Node): true | undefined => {
      if (
        (ts.isIdentifier(node) || ts.isShorthandPropertyAssignment(node)) &&
        isWritten(node)
      ) {
        const reference = ts.isShorthandPropertyAssignment(node)
          ? checker.getShorthandAssignmentValueSymbol(node)
          : checker.getSymbolAtLocation(node);
        if (reference === symbol) return true;
      }
      return ts.forEachChild(node, hasWrite);
    };
    return hasWrite(fn) ? undefined : { fn, position, symbol };
  };
  const parameters = new WeakMap<
    ts.ParameterDeclaration,
    ReturnType<typeof readParameter>
  >();
  const parameterBinding = (parameter: ts.ParameterDeclaration) => {
    if (!parameters.has(parameter))
      parameters.set(parameter, readParameter(parameter));
    return parameters.get(parameter);
  };
  return {
    allForParameter: (parameter: ts.ParameterDeclaration) => {
      const binding = parameterBinding(parameter);
      if (isNil(binding)) return undefined;
      const calls = callsFor(binding.fn);
      return isNil(calls)
        ? undefined
        : collectInlineArguments(calls, binding.position);
    },
    forCall: (fn: ts.Node, call: ts.CallExpression) => {
      if (
        (!ts.isFunctionDeclaration(fn) && !inlineFunction(fn)) ||
        !call.arguments.some((argument) =>
          inlineFunction(skipParentheses(argument)),
        )
      )
        return undefined;
      if (!callsFor(fn)?.includes(call)) return undefined;
      const bindings = new Map<ts.Symbol, InlineFunction>();
      for (const parameter of fn.parameters) {
        const binding = parameterBinding(parameter);
        if (isNil(binding)) continue;
        const callback = inlineArgument(call, binding.position);
        if (!isNil(callback)) bindings.set(binding.symbol, callback);
      }
      return bindings.size > 0 ? bindings : undefined;
    },
  };
};

const parameterCallers = new WeakMap<
  SourceContext,
  ReturnType<typeof createCallerLookup>
>();

/** 同じファイルの呼び出しが、再代入されない引数に渡したその場の関数を調べる。 */
export const createLocalParameterCallers = (context: SourceContext) => {
  const cached = parameterCallers.get(context);
  if (!isNil(cached)) return cached;
  const lookup = createCallerLookup(context);
  parameterCallers.set(context, lookup);
  return lookup;
};
