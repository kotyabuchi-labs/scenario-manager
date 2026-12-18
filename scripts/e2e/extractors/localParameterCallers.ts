import { isNil } from 'ramda';
import ts from 'typescript';

import { inlineFunction } from './callbackTruth';
import { collectDirectCalls, directCallOf } from './localDirectCalls';
import { isWritten } from './writeTargets';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

type InlineFunction = ts.ArrowFunction | ts.FunctionExpression;
type LocalFunction = ts.FunctionDeclaration | InlineFunction;

/** 括弧だけを外し、await のように評価を伴う式はその場の関数とみなさない。 */
export const skipParentheses = (input: ts.Expression) => {
  let expression = input;
  while (ts.isParenthesizedExpression(expression))
    expression = expression.expression;
  return expression;
};

/** 値を囲んでいる括弧の最も外側を返す。 */
export const outermostParentheses = (input: ts.Node) => {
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
  const directCalls = new WeakMap<
    LocalFunction,
    ReturnType<typeof collectLocalDirectCalls>
  >();
  const callsFor = (fn: LocalFunction) => {
    if (!directCalls.has(fn))
      directCalls.set(fn, collectLocalDirectCalls(context, fn));
    return directCalls.get(fn);
  };
  const readParameter = (parameter: ts.ParameterDeclaration) =>
    readProgramParameter(context, parameter);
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

type ProgramReferences = {
  calls: Map<ts.Symbol, ts.CallExpression[]>;
  rejected: Set<ts.Symbol>;
  dynamicFiles: Set<ts.SourceFile>;
  written: Set<ts.Symbol>;
  values: Map<ts.Symbol, ts.Node[]>;
  unavailable: Set<ts.Symbol>;
};

const programReferences = new WeakMap<ts.Program, ProgramReferences>();

const typePosition = (node: ts.Node) => {
  for (let parent = node.parent; !isNil(parent); parent = parent.parent) {
    if (ts.isTypeNode(parent) && !ts.isExpressionWithTypeArguments(parent))
      return true;
    if (!ts.isQualifiedName(parent)) return false;
  }
  return false;
};

/** import/exportの別名をたどり、途中に型専用の宣言があるかを調べる。 */
export const typeOnlyAlias = (
  checker: ts.TypeChecker,
  input: ts.Symbol | undefined,
) => {
  const seen = new Set<ts.Symbol>();
  for (let symbol = input; !isNil(symbol) && !seen.has(symbol); ) {
    seen.add(symbol);
    if (symbol.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration))
      return true;
    symbol =
      (symbol.flags & ts.SymbolFlags.Alias) !== 0
        ? checker.getImmediateAliasedSymbol(symbol)
        : undefined;
  }
  return false;
};

/** 別名を実宣言に戻し、program 内の参照を一度だけ検査する。 */
const referencesForProgram = (context: SourceContext) => {
  const { checker, program } = context;
  const cached = programReferences.get(program);
  if (!isNil(cached)) return cached;
  const calls = new Map<ts.Symbol, ts.CallExpression[]>();
  const rejected = new Set<ts.Symbol>();
  const dynamicFiles = new Set<ts.SourceFile>();
  const written = new Set<ts.Symbol>();
  const values = new Map<ts.Symbol, ts.Node[]>();
  const unavailable = new Set<ts.Symbol>();
  const files = projectFiles(program);
  const sources = new Set(files);
  const projectModule = (symbol: ts.Symbol) =>
    symbol.declarations?.some(
      (node) => ts.isSourceFile(node) && sources.has(node),
    );
  const functionBinding = (symbol: ts.Symbol) =>
    symbol.declarations?.some(
      (node) =>
        sources.has(node.getSourceFile()) &&
        (ts.isFunctionDeclaration(node) ||
          ts.isFunctionExpression(node) ||
          (ts.isVariableDeclaration(node) &&
            !isNil(node.initializer) &&
            (inlineFunction(skipParentheses(node.initializer)) ||
              ts.isCallExpression(skipParentheses(node.initializer)))) ||
          ts.isExportAssignment(node)),
    );
  const resolve = (symbol: ts.Symbol | undefined) =>
    !isNil(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  const rejectedModules = new Set<ts.Symbol>();
  const rejectModule = (symbol: ts.Symbol | undefined) => {
    if (isNil(symbol) || !projectModule(symbol) || rejectedModules.has(symbol))
      return;
    rejectedModules.add(symbol);
    for (const declaration of symbol.declarations ?? [])
      if (ts.isSourceFile(declaration)) dynamicFiles.add(declaration);
    for (const exported of checker.getExportsOfModule(symbol)) {
      const target = resolve(exported);
      if (isNil(target)) continue;
      rejected.add(target);
      unavailable.add(target);
      if (projectModule(target)) rejectModule(target);
    }
  };
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      const specifier = node.arguments[0];
      if (!isNil(specifier))
        rejectModule(checker.getSymbolAtLocation(specifier));
    }
    if (ts.isIdentifier(node)) {
      const parent = node.parent;
      const reference = ts.isShorthandPropertyAssignment(parent)
        ? checker.getShorthandAssignmentValueSymbol(parent)
        : checker.getSymbolAtLocation(node);
      const symbol = resolve(reference);
      const value =
        ts.isPropertyAccessExpression(parent) && parent.name === node
          ? parent
          : node;
      if (
        !isNil(symbol) &&
        (isWritten(value) ||
          (ts.isShorthandPropertyAssignment(parent) && isWritten(parent)))
      )
        written.add(symbol);
      if (
        !isNil(symbol) &&
        (projectModule(symbol) || functionBinding(symbol)) &&
        !ts.isImportSpecifier(parent) &&
        !ts.isImportClause(parent) &&
        !ts.isNamespaceImport(parent) &&
        !ts.isNamespaceExport(parent) &&
        !ts.isExportSpecifier(parent) &&
        !typePosition(node) &&
        !(ts.isExportAssignment(parent) && !parent.isExportEquals) &&
        !symbol.declarations?.some(
          (declaration) =>
            (ts.isVariableDeclaration(declaration) ||
              ts.isFunctionDeclaration(declaration) ||
              ts.isFunctionExpression(declaration)) &&
            declaration.name === node,
        )
      ) {
        // namespace 自体の値渡しでは、公開関数の呼び出しを列挙できない。
        if (projectModule(symbol)) {
          const receiver =
            ts.isPropertyAccessExpression(parent) && parent.name === node
              ? parent
              : node;
          const member = receiver.parent;
          if (
            !ts.isPropertyAccessExpression(member) ||
            member.expression !== receiver ||
            typeOnlyAlias(checker, reference)
          )
            rejectModule(symbol);
        } else {
          const callee = outermostParentheses(value);
          const typeOnly = typeOnlyAlias(checker, reference);
          const sitesForValue = values.get(symbol) ?? [];
          sitesForValue.push(callee);
          values.set(symbol, sitesForValue);
          if (typeOnly) unavailable.add(symbol);
          const call = directCallOf(callee);
          if (isNil(call) || typeOnly) rejected.add(symbol);
          else {
            const sites = calls.get(symbol) ?? [];
            sites.push(call);
            calls.set(symbol, sites);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  for (const file of files) visit(file);
  const result = {
    calls,
    rejected,
    dynamicFiles,
    written,
    values,
    unavailable,
  };
  programReferences.set(program, result);
  return result;
};

/** 動的に取得される値を除き、同じ参照索引から実行時の利用箇所を返す。 */
export const collectProgramValueReferences = (
  context: SourceContext,
  symbol: ts.Symbol,
): readonly ts.Node[] | undefined => {
  const { values, unavailable, dynamicFiles } = referencesForProgram(context);
  const target =
    (symbol.flags & ts.SymbolFlags.Alias) !== 0
      ? context.checker.getAliasedSymbol(symbol)
      : symbol;
  if (
    unavailable.has(target) ||
    target.declarations?.some((node) => dynamicFiles.has(node.getSourceFile()))
  )
    return undefined;
  return values.get(target) ?? [];
};

/** 別ファイルからの代入も含めて、同じ参照索引で値の書き換えを調べる。 */
export const isProgramValueWritten = (
  context: SourceContext,
  symbol: ts.Symbol,
) => {
  const target =
    (symbol.flags & ts.SymbolFlags.Alias) !== 0
      ? context.checker.getAliasedSymbol(symbol)
      : symbol;
  return referencesForProgram(context).written.has(target);
};

/** 全ファイルで直接呼び出される関数だけを受け入れる。 */
/**
 * 宣言した名前への program 全体の直接の呼び出し。直接の呼び出し以外の参照や動的 import があれば返さない。
 * 呼び出しが無ければ空の配列を返す。
 */
const programNameReferences = (context: SourceContext, name: ts.Identifier) => {
  const symbol = context.checker.getSymbolAtLocation(name);
  if (isNil(symbol) || symbol.declarations?.length !== 1) return undefined;
  const { calls, rejected, dynamicFiles } = referencesForProgram(context);
  if (rejected.has(symbol) || dynamicFiles.has(name.getSourceFile()))
    return undefined;
  return calls.get(symbol) ?? [];
};

export const collectProgramDirectCalls = (
  context: SourceContext,
  fn: LocalFunction,
): readonly ts.CallExpression[] | undefined => {
  const parent = outermostParentheses(fn).parent;
  const declaration = ts.isFunctionDeclaration(fn)
    ? fn
    : ts.isVariableDeclaration(parent) &&
        ts.isVariableDeclarationList(parent.parent) &&
        (parent.parent.flags & ts.NodeFlags.Const) !== 0
      ? parent
      : undefined;
  if (
    isNil(declaration) ||
    isNil(declaration.name) ||
    !ts.isIdentifier(declaration.name)
  )
    return undefined;
  const outer = programNameReferences(context, declaration.name);
  if (isNil(outer)) return undefined;
  const { calls, rejected } = referencesForProgram(context);
  const inner =
    ts.isFunctionExpression(fn) && !isNil(fn.name)
      ? context.checker.getSymbolAtLocation(fn.name)
      : undefined;
  if (!isNil(inner) && rejected.has(inner)) return undefined;
  const sites = [...outer, ...(isNil(inner) ? [] : (calls.get(inner) ?? []))];
  return sites.length > 0 ? sites : undefined;
};

/** const の名前への参照が program 全体ですべて直接の呼び出しなら、その呼び出しを返す。 */
export const collectProgramNameCalls = (
  context: SourceContext,
  name: ts.Identifier,
): readonly ts.CallExpression[] | undefined => {
  const sites = programNameReferences(context, name);
  return isNil(sites) || sites.length === 0 ? undefined : sites;
};

type ParameterBinding = ts.ParameterDeclaration | ts.BindingElement;

/** 位置引数と object literal の一段の分割代入を対応付ける。 */
const readProgramParameter = (
  context: SourceContext,
  declaration: ParameterBinding,
) => {
  const { checker } = context;
  const parameter = ts.isParameter(declaration)
    ? declaration
    : ts.isObjectBindingPattern(declaration.parent) &&
        ts.isParameter(declaration.parent.parent)
      ? declaration.parent.parent
      : undefined;
  if (isNil(parameter) || !isNil(parameter.dotDotDotToken)) return undefined;
  const fn = parameter.parent;
  if ((!ts.isFunctionDeclaration(fn) && !inlineFunction(fn)) || isNil(fn.body))
    return undefined;
  const { name } = declaration;
  if (
    !ts.isIdentifier(name) ||
    name.text === 'this' ||
    !isNil(declaration.dotDotDotToken)
  )
    return undefined;
  const symbol = checker.getSymbolAtLocation(name);
  // var などが同じ束縛を再宣言できるため、引数だけで定義された symbol を使う。
  if (isNil(symbol) || symbol.declarations?.length !== 1) return undefined;
  const key = ts.isBindingElement(declaration)
    ? (declaration.propertyName ?? name)
    : undefined;
  if (!isNil(key) && !ts.isIdentifier(key) && !ts.isStringLiteralLike(key))
    return undefined;
  const first = fn.parameters[0];
  // TypeScript の this 引数は呼び出し時の引数に含まれない。
  const offset =
    !isNil(first) && ts.isIdentifier(first.name) && first.name.text === 'this'
      ? 1
      : 0;
  const position = fn.parameters.indexOf(parameter) - offset;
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
  if (hasWrite(fn)) return undefined;
  return {
    fn,
    symbol,
    position,
    key: key?.text,
    parameterDefault: parameter.initializer,
    memberDefault: ts.isBindingElement(declaration)
      ? declaration.initializer
      : undefined,
  };
};

type ArgumentReading =
  | { kind: 'bound'; expression: ts.Expression }
  | { kind: 'absent' };

const bound = (value: ts.Expression | undefined): ArgumentReading =>
  isNil(value)
    ? { kind: 'absent' }
    : { kind: 'bound', expression: skipParentheses(value) };

/** メンバーが省略された場合と、値を確定できない場合を区別する。 */
export const readObjectLiteralMember = (
  argument: ts.Expression,
  key: string,
): ArgumentReading | undefined => {
  const expression = skipParentheses(argument);
  if (!ts.isObjectLiteralExpression(expression)) return undefined;
  let value: ts.Expression | undefined;
  for (const property of expression.properties) {
    if (
      ts.isSpreadAssignment(property) ||
      ts.isComputedPropertyName(property.name)
    )
      return undefined;
    if (
      ts.isPropertyAssignment(property) &&
      (ts.isIdentifier(property.name) ||
        ts.isStringLiteralLike(property.name)) &&
      property.name.text === '__proto__'
    )
      return undefined;
    if (
      (!ts.isIdentifier(property.name) &&
        !ts.isStringLiteralLike(property.name)) ||
      property.name.text !== key
    )
      continue;
    if (!isNil(value)) return undefined;
    if (
      ts.isShorthandPropertyAssignment(property) &&
      isNil(property.objectAssignmentInitializer)
    )
      value = property.name;
    else if (ts.isPropertyAssignment(property)) value = property.initializer;
    else return undefined;
  }
  return bound(value);
};

const argumentExpression = (
  call: ts.CallExpression,
  binding: NonNullable<ReturnType<typeof readProgramParameter>>,
  useDefaults: boolean,
): ArgumentReading | undefined => {
  if (call.arguments.some(ts.isSpreadElement)) return undefined;
  const { position, key } = binding;
  const argument =
    call.arguments[position] ??
    (useDefaults ? binding.parameterDefault : undefined);
  if (isNil(key)) return bound(argument);
  if (isNil(argument)) return undefined;
  const member = readObjectLiteralMember(argument, key);
  return member?.kind === 'absent' && useDefaults
    ? bound(binding.memberDefault)
    : member;
};

/** program をまたぐ呼び出しの引数を、供給された式のまま返す。 */
export const createProgramParameterCallers = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const cache = new WeakMap<
    LocalFunction,
    readonly ts.CallExpression[] | undefined
  >();
  const callsFor = (fn: LocalFunction) => {
    if (!cache.has(fn)) {
      const calls = collectProgramDirectCalls(context, fn);
      // 同一ファイル内だけの解析には従来の補助を使う。
      cache.set(
        fn,
        calls?.some((call) => call.getSourceFile() !== fn.getSourceFile())
          ? calls
          : undefined,
      );
    }
    return cache.get(fn);
  };
  const parameters = new WeakMap<
    ParameterBinding,
    ReturnType<typeof readProgramParameter>
  >();
  const bindingFor = (declaration: ParameterBinding) => {
    if (!parameters.has(declaration))
      parameters.set(declaration, readProgramParameter(context, declaration));
    return parameters.get(declaration);
  };
  return {
    allForParameter: (declaration: ParameterBinding, allowAbsent = false) => {
      const binding = bindingFor(declaration);
      if (isNil(binding)) return undefined;
      const calls = callsFor(binding.fn);
      if (isNil(calls)) return undefined;
      const values: (InlineFunction | ts.Identifier)[] = [];
      for (const call of calls) {
        const reading = argumentExpression(call, binding, true);
        if (isNil(reading)) return undefined;
        if (reading.kind === 'absent') {
          if (!allowAbsent) return undefined;
          continue;
        }
        const value = reading.expression;
        if (inlineFunction(value)) {
          values.push(value);
          continue;
        }
        if (!ts.isIdentifier(value)) return undefined;
        const symbol = index.valueSymbol(value);
        const target = isNil(symbol) ? undefined : index.resolveSymbol(symbol);
        if (
          isNil(target) ||
          ts.isConstructorDeclaration(target.node) ||
          typeOnlyAlias(context.checker, symbol)
        )
          return undefined;
        if (ts.isFunctionDeclaration(target.node) && !isNil(target.node.name)) {
          const declaration = context.checker.getSymbolAtLocation(
            target.node.name,
          );
          if (
            !isNil(declaration) &&
            referencesForProgram(context).written.has(declaration)
          )
            return undefined;
        }
        values.push(value);
      }
      return values;
    },
    /** 全呼び出し元が渡した式を、関数かどうかを問わずそのまま返す。省略した呼び出し元があれば返さない。 */
    boundArgumentsForParameter: (declaration: ParameterBinding) => {
      const binding = bindingFor(declaration);
      if (isNil(binding)) return undefined;
      const calls = callsFor(binding.fn);
      if (isNil(calls)) return undefined;
      const values: ts.Expression[] = [];
      for (const call of calls) {
        const reading = argumentExpression(call, binding, true);
        if (reading?.kind !== 'bound') return undefined;
        values.push(reading.expression);
      }
      return values;
    },
    forCall: (fn: ts.Node, call: ts.CallExpression) => {
      if (
        (!ts.isFunctionDeclaration(fn) && !inlineFunction(fn)) ||
        !callsFor(fn)?.includes(call)
      )
        return undefined;
      const values = new Map<ts.Symbol, ts.Expression | undefined>();
      for (const parameter of fn.parameters) {
        const declarations = ts.isObjectBindingPattern(parameter.name)
          ? parameter.name.elements
          : [parameter];
        for (const declaration of declarations) {
          const binding = bindingFor(declaration);
          if (isNil(binding)) continue;
          const reading = argumentExpression(call, binding, false);
          values.set(
            binding.symbol,
            reading?.kind === 'bound' &&
              (inlineFunction(reading.expression) ||
                ts.isIdentifier(reading.expression))
              ? reading.expression
              : undefined,
          );
        }
      }
      return values.size > 0 ? values : undefined;
    },
  };
};
