import { isNil } from 'ramda';
import ts from 'typescript';

import { typeOnlyAlias } from './localParameterCallers';
import { standardMethod } from './standardLibrary';
import { isWritten } from './writeTargets';

import type { SourceContext } from '../source';
import type { FunctionNode, SourceIndex } from '../sourceIndex';
import type { BoundValue, Frame } from './surfaceTypes';

type Field = { name: string; value: ts.Expression; source: ts.Node };

const isTransparent = (
  node: ts.Node,
): node is
  | ts.ParenthesizedExpression
  | ts.AsExpression
  | ts.TypeAssertion
  | ts.SatisfiesExpression
  | ts.NonNullExpression =>
  ts.isParenthesizedExpression(node) ||
  ts.isAsExpression(node) ||
  ts.isTypeAssertionExpression(node) ||
  ts.isSatisfiesExpression(node) ||
  ts.isNonNullExpression(node);

const unwrap = (input: ts.Expression): ts.Expression => {
  let node = input;
  while (isTransparent(node)) node = node.expression;
  return node;
};

/** 静的なown propertyの値を宣言順に読む。 */
export const staticObjectFields = (literal: ts.ObjectLiteralExpression) => {
  const fields = new Map<string, ts.Expression>();
  for (const property of literal.properties) {
    if (
      !ts.isPropertyAssignment(property) ||
      (!ts.isIdentifier(property.name) && !ts.isStringLiteral(property.name)) ||
      property.name.text === '__proto__' ||
      fields.has(property.name.text)
    )
      return undefined;
    fields.set(property.name.text, property.initializer);
  }
  return fields;
};

type ConstantReferences = {
  values: Map<ts.Symbol, ts.Node[]>;
  unsafeArrayFiles: Set<ts.SourceFile>;
  unsafeObjectValues: boolean;
};

// 同じProgramでもcontextごとに見えるファイルが違うため、見えるファイルの一覧を鍵にする。
const programConstants = new WeakMap<
  readonly ts.SourceFile[],
  ConstantReferences
>();
const callbackMethods = new Set([
  'map',
  'filter',
  'every',
  'some',
  'find',
  'findIndex',
  'findLast',
  'findLastIndex',
  'forEach',
  'flatMap',
  'reduce',
  'reduceRight',
  'toSorted',
]);
const scalarMethods = new Set([
  'includes',
  'indexOf',
  'lastIndexOf',
  'join',
  'slice',
  'concat',
  'at',
  'toReversed',
  'toSpliced',
  'with',
  'keys',
]);
const rowResultMethods = new Set([
  'at',
  'find',
  'findLast',
  'reduce',
  'reduceRight',
]);
const arrayResultMethods = new Set([
  'filter',
  'slice',
  'concat',
  'toReversed',
  'toSorted',
  'toSpliced',
  'with',
]);

/** import先の静的な定数と、program内の利用箇所を共有して調べる。 */
export const createStaticConstantReader = (context: SourceContext) => {
  const { checker, program } = context;
  const indexedSources = new Set(
    context.files.map(({ sourceFile }) => sourceFile),
  );
  const resolve = (symbol: ts.Symbol | undefined) =>
    !isNil(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  const constDeclaration = (symbol: ts.Symbol | undefined) => {
    const declaration = symbol?.valueDeclaration;
    return !isNil(declaration) &&
      ts.isVariableDeclaration(declaration) &&
      ts.isVariableDeclarationList(declaration.parent) &&
      (declaration.parent.flags & ts.NodeFlags.Const) !== 0
      ? declaration
      : undefined;
  };
  const references = () => {
    const cached = programConstants.get(context.projectFiles);
    if (!isNil(cached)) return cached;
    const values = new Map<ts.Symbol, ts.Node[]>();
    const unsafeArrayFiles = new Set<ts.SourceFile>();
    let unsafeObjectValues = false;
    const addReference = (symbol: ts.Symbol, node: ts.Node) => {
      const sites = values.get(symbol) ?? [];
      sites.push(node);
      values.set(symbol, sites);
    };
    const isProjectModule = (symbol: ts.Symbol) =>
      symbol.declarations?.some(
        (node) => ts.isSourceFile(node) && indexedSources.has(node),
      ) === true;
    const escapedModules = new Set<ts.Symbol>();
    const escapeModule = (symbol: ts.Symbol | undefined, node: ts.Node) => {
      if (
        isNil(symbol) ||
        !isProjectModule(symbol) ||
        escapedModules.has(symbol)
      )
        return;
      escapedModules.add(symbol);
      for (const exported of checker.getExportsOfModule(symbol)) {
        const target = resolve(exported);
        if (isNil(target)) continue;
        if (isProjectModule(target)) escapeModule(target, node);
        else addReference(target, node);
      }
    };
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword
      ) {
        const specifier = node.arguments[0];
        if (!isNil(specifier))
          escapeModule(checker.getSymbolAtLocation(specifier), node);
      }
      if (ts.isIdentifier(node)) {
        const parent = node.parent;
        const symbol = resolve(
          ts.isShorthandPropertyAssignment(parent)
            ? checker.getShorthandAssignmentValueSymbol(parent)
            : checker.getSymbolAtLocation(node),
        );
        if (
          node.text === 'Array' &&
          !ts.isTypeNode(parent) &&
          symbol?.declarations?.some((declaration) =>
            program.isSourceFileDefaultLibrary(declaration.getSourceFile()),
          )
        ) {
          const base =
            ts.isPropertyAccessExpression(parent) && parent.name === node
              ? parent
              : node;
          const use = base.parent;
          if (
            !ts.isPropertyAccessExpression(use) ||
            use.expression !== base ||
            use.name.text === 'prototype'
          )
            unsafeArrayFiles.add(node.getSourceFile());
        }
        if (
          node.text === 'values' &&
          ts.isPropertyAccessExpression(parent) &&
          parent.name === node &&
          isWritten(parent) &&
          standardMethod(context, node, ['ObjectConstructor'])
        )
          unsafeObjectValues = true;
        // `Object[key] = ...` はキーを静的に決められないので、values の差し替えとみなす。
        if (
          node.text === 'Object' &&
          ts.isElementAccessExpression(parent) &&
          parent.expression === node &&
          isWritten(parent) &&
          symbol?.declarations?.some((declaration) =>
            program.isSourceFileDefaultLibrary(declaration.getSourceFile()),
          )
        )
          unsafeObjectValues = true;
        if (
          !isNil(symbol) &&
          isProjectModule(symbol) &&
          !ts.isNamespaceImport(parent) &&
          !ts.isImportClause(parent) &&
          !ts.isImportSpecifier(parent) &&
          !ts.isExportSpecifier(parent) &&
          !ts.isNamespaceExport(parent) &&
          !ts.isTypeNode(parent) &&
          !(ts.isPropertyAccessExpression(parent) && parent.expression === node)
        )
          escapeModule(symbol, node);
        const declaration = constDeclaration(symbol);
        if (
          !isNil(symbol) &&
          !isNil(declaration) &&
          indexedSources.has(declaration.getSourceFile()) &&
          !isNil(declaration.initializer) &&
          !ts.isImportSpecifier(parent) &&
          !ts.isImportClause(parent) &&
          !ts.isExportSpecifier(parent) &&
          !ts.isTypeNode(parent)
        ) {
          // メソッドの結果を保持するconstも同じ索引で参照先をたどる。
          if (node === declaration.name) {
            if (!values.has(symbol)) values.set(symbol, []);
          } else {
            const value =
              ts.isPropertyAccessExpression(parent) && parent.name === node
                ? parent
                : node;
            addReference(symbol, value);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    for (const source of context.projectFiles) visit(source);
    const result = { values, unsafeArrayFiles, unsafeObjectValues };
    programConstants.set(context.projectFiles, result);
    return result;
  };
  const readonlyArray = (type: ts.Type): boolean => {
    if (type.isUnion())
      return (
        type.types.some(readonlyArray) &&
        type.types.every(
          (part) =>
            (part.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined)) !== 0 ||
            readonlyArray(part),
        )
      );
    if (checker.isTupleType(type)) {
      const tuple = type as ts.TupleTypeReference;
      return tuple.target.readonly;
    }
    const symbol = type.getSymbol();
    return (
      checker.isArrayType(type) &&
      symbol?.name === 'ReadonlyArray' &&
      symbol.declarations?.some((node) =>
        program.isSourceFileDefaultLibrary(node.getSourceFile()),
      ) === true
    );
  };
  const objectValuesCall = (input: ts.Node) => {
    const call = input.parent;
    if (
      !ts.isCallExpression(call) ||
      call.arguments.length !== 1 ||
      call.arguments[0] !== input ||
      call.questionDotToken
    )
      return false;
    const member = call.expression;
    if (!ts.isPropertyAccessExpression(member)) return false;
    const receiverDeclaration = checker.getSymbolAtLocation(
      member.expression,
    )?.valueDeclaration;
    return (
      !isNil(receiverDeclaration) &&
      program.isSourceFileDefaultLibrary(receiverDeclaration.getSourceFile()) &&
      !member.questionDotToken &&
      member.name.text === 'values' &&
      standardMethod(context, member.name, ['ObjectConstructor'])
    );
  };
  const readonlyArgument = (input: ts.Node) => {
    const call = input.parent;
    if (!ts.isCallExpression(call) || call.arguments.some(ts.isSpreadElement))
      return false;
    const position = call.arguments.findIndex((argument) => argument === input);
    if (position < 0) return false;
    const parameter = checker.getResolvedSignature(call)?.parameters[position];
    const declaration = parameter?.valueDeclaration;
    return (
      !isNil(parameter) &&
      !isNil(declaration) &&
      ts.isParameter(declaration) &&
      isNil(declaration.dotDotDotToken) &&
      readonlyArray(checker.getTypeOfSymbolAtLocation(parameter, declaration))
    );
  };
  const scalar = (type: ts.Type): boolean =>
    type.isUnion()
      ? type.types.every(scalar)
      : (type.flags &
          (ts.TypeFlags.StringLike |
            ts.TypeFlags.NumberLike |
            ts.TypeFlags.BooleanLike |
            ts.TypeFlags.Null |
            ts.TypeFlags.Undefined)) !==
        0;
  const hasScalarElements = (node: ts.Node) => {
    const element = checker.getIndexTypeOfType(
      checker.getTypeAtLocation(node),
      ts.IndexKind.Number,
    );
    return !isNil(element) && scalar(element);
  };
  const copiesScalarFields = (name: ts.BindingName): boolean =>
    ts.isIdentifier(name)
      ? scalar(checker.getTypeAtLocation(name))
      : name.elements.every(
          (element) =>
            ts.isBindingElement(element) &&
            isNil(element.initializer) &&
            isNil(element.dotDotDotToken) &&
            copiesScalarFields(element.name),
        );
  const readOnlyUse = (node: ts.Node, array: boolean): boolean => {
    const parent = node.parent;
    if (
      (isTransparent(parent) && parent.expression === node) ||
      isWritten(node)
    )
      return false;
    if (
      ts.isExpressionStatement(parent) ||
      (ts.isIfStatement(parent) && parent.expression === node)
    )
      return true;
    if (ts.isVariableDeclaration(parent) && parent.initializer === node) {
      if (!ts.isIdentifier(parent.name)) return copiesScalarFields(parent.name);
      const symbol = checker.getSymbolAtLocation(parent.name);
      return (
        !isNil(symbol) &&
        constDeclaration(symbol) === parent &&
        onlyReadUses(symbol, array)
      );
    }
    if (
      (ts.isJsxOpeningElement(parent) ||
        ts.isJsxClosingElement(parent) ||
        ts.isJsxSelfClosingElement(parent)) &&
      parent.tagName === node &&
      checker.getTypeAtLocation(node).getCallSignatures().length > 0
    )
      return true;
    if (!array && ts.isJsxExpression(parent) && jsxReadsRow(parent))
      return true;
    if (!array && ts.isJsxSpreadAttribute(parent)) {
      const tag = parent.parent.parent.tagName;
      if (ts.isIdentifier(tag) && /^[a-z]/u.test(tag.text)) return true;
      // 行の束縛は部品にspreadできない。直接importした属性用literalは従来通り扱う。
      if (!ts.isIdentifier(node)) return false;
      const alias = checker.getSymbolAtLocation(node);
      if (isNil(alias) || (alias.flags & ts.SymbolFlags.Alias) === 0)
        return false;
      const declaration = constDeclaration(resolve(alias));
      if (isNil(declaration) || isNil(declaration.initializer)) return false;
      const literal = unwrap(declaration.initializer);
      if (!ts.isObjectLiteralExpression(literal)) return false;
      const fields = staticObjectFields(literal);
      return (
        !isNil(fields) &&
        [...fields.values()].every((value) =>
          scalar(checker.getTypeAtLocation(unwrap(value))),
        )
      );
    }
    if (!array && objectValuesCall(node)) {
      return !references().unsafeObjectValues && readOnlyUse(parent, true);
    }
    if (array && hasScalarElements(node) && readonlyArgument(node)) return true;
    if (
      (ts.isPropertyAccessExpression(parent) ||
        ts.isElementAccessExpression(parent)) &&
      parent.expression === node
    ) {
      if (isWritten(parent)) return false;
      if (array && ts.isPropertyAccessExpression(parent)) {
        if (parent.name.text === 'length') return true;
        const call = parent.parent;
        if (
          !ts.isCallExpression(call) ||
          call.expression !== parent ||
          !standardMethod(context, parent.name, ['Array', 'ReadonlyArray'])
        )
          return false;
        const method = parent.name.text;
        if (callbackMethods.has(method)) {
          const callback = call.arguments[0];
          const reduces = method === 'reduce' || method === 'reduceRight';
          const limit = reduces ? 3 : 2;
          if (method !== 'toSorted' || !isNil(callback)) {
            if (
              isNil(callback) ||
              !ts.isArrowFunction(callback) ||
              callback.parameters.length > limit ||
              callback.parameters.some(
                (parameter) => !isNil(parameter.dotDotDotToken),
              ) ||
              !bindingsReadOnly(
                callback.parameters.map(({ name }) => name),
                callback.body,
                reduces,
              )
            )
              return false;
          }
        } else if (!scalarMethods.has(method)) return false;
        // 元の行を指し得る戻り値は、その利用先まで読み取りであることを確認する。
        if (!hasScalarElements(node)) {
          if (rowResultMethods.has(method)) return readOnlyUse(call, false);
          if (arrayResultMethods.has(method)) return readOnlyUse(call, true);
        }
        return true;
      }
      if (scalar(checker.getTypeAtLocation(parent))) return true;
      return readOnlyUse(parent, false);
    }
    return false;
  };
  // 配列の要素がobjectの場合もcallbackからの書き換え・参照渡しを検査する。
  const bindingsReadOnly = (
    names: readonly ts.BindingName[],
    body: ts.Node,
    returnsRow = false,
  ): boolean => {
    const objects = new Set<ts.Symbol>();
    const bindings = (name: ts.BindingName): boolean => {
      if (ts.isIdentifier(name)) {
        const symbol = checker.getSymbolAtLocation(name);
        if (isNil(symbol)) return false;
        if (!scalar(checker.getTypeAtLocation(name))) objects.add(symbol);
        return true;
      }
      return name.elements.every(
        (element) =>
          ts.isBindingElement(element) &&
          isNil(element.initializer) &&
          isNil(element.dotDotDotToken) &&
          bindings(element.name),
      );
    };
    if (!names.every(bindings)) return false;
    const visit = (node: ts.Node): boolean => {
      if (ts.isIdentifier(node)) {
        const symbol = ts.isShorthandPropertyAssignment(node.parent)
          ? checker.getShorthandAssignmentValueSymbol(node.parent)
          : checker.getSymbolAtLocation(node);
        if (!isNil(symbol) && objects.has(symbol)) {
          // reduceの行返却は呼び出し結果の参照検査で確認する。
          if (
            returnsRow &&
            (node === body ||
              (ts.isReturnStatement(node.parent) &&
                node.parent.expression === node &&
                enclosingFunction(node) === body.parent))
          )
            return false;
          if (!readOnlyUse(node, false)) return true;
        }
      }
      return ts.forEachChild(node, visit) === true;
    };
    return !visit(body);
  };
  const jsxPropsReadOnly = new WeakMap<ts.BindingElement, boolean>();
  // 行を受け取る部品が、そのpropを分割代入して読む場合も実際の束縛を確認する。
  const jsxReadsRow = (expression: ts.JsxExpression): boolean => {
    const attribute = expression.parent;
    if (!ts.isJsxAttribute(attribute) || !ts.isIdentifier(attribute.name))
      return false;
    const opening = attribute.parent.parent;
    if (
      (!ts.isJsxOpeningElement(opening) &&
        !ts.isJsxSelfClosingElement(opening)) ||
      !ts.isIdentifier(opening.tagName)
    )
      return false;
    const declaration = constDeclaration(
      resolve(checker.getSymbolAtLocation(opening.tagName)),
    );
    if (
      isNil(declaration) ||
      isNil(declaration.initializer) ||
      !indexedSources.has(declaration.getSourceFile())
    )
      return false;
    const component = unwrap(declaration.initializer);
    if (!ts.isArrowFunction(component)) return false;
    const pattern = component.parameters[0]?.name;
    if (isNil(pattern) || !ts.isObjectBindingPattern(pattern)) return false;
    const name = attribute.name.text;
    const properties = pattern.elements.filter((element) => {
      const key = element.propertyName ?? element.name;
      return (
        (ts.isIdentifier(key) || ts.isStringLiteral(key)) && key.text === name
      );
    });
    const property = properties[0];
    if (
      pattern.elements.some(
        (element) =>
          !isNil(element.propertyName) &&
          ts.isComputedPropertyName(element.propertyName),
      ) ||
      properties.length !== 1 ||
      isNil(property) ||
      !ts.isObjectBindingPattern(property.name) ||
      !isNil(property.initializer) ||
      !isNil(property.dotDotDotToken)
    )
      return false;
    const cached = jsxPropsReadOnly.get(property);
    if (!isNil(cached)) return cached;
    jsxPropsReadOnly.set(property, false);
    const proven = bindingsReadOnly([property.name], component.body);
    jsxPropsReadOnly.set(property, proven);
    return proven;
  };
  const safe = new WeakMap<ts.VariableDeclaration, boolean>();
  const readOnly = new WeakMap<ts.Symbol, Map<boolean, boolean>>();
  const onlyReadUses = (symbol: ts.Symbol, array: boolean) => {
    const modes = readOnly.get(symbol) ?? new Map<boolean, boolean>();
    const cached = modes.get(array);
    if (!isNil(cached)) return cached;
    // 循環する別名は証明できない。配列・objectの判定はそれぞれ覚える。
    modes.set(array, false);
    readOnly.set(symbol, modes);
    const sites = references().values.get(symbol);
    const proven =
      !isNil(sites) && sites.every((node) => readOnlyUse(node, array));
    modes.set(array, proven);
    return proven;
  };
  const safeArrayMethods = (source?: ts.SourceFile) => {
    const { unsafeArrayFiles } = references();
    return isNil(source)
      ? unsafeArrayFiles.size === 0
      : !unsafeArrayFiles.has(source);
  };
  const staticValue = (input: ts.Expression): boolean => {
    const value = unwrap(input);
    if (
      ts.isStringLiteralLike(value) ||
      ts.isNumericLiteral(value) ||
      [
        ts.SyntaxKind.TrueKeyword,
        ts.SyntaxKind.FalseKeyword,
        ts.SyntaxKind.NullKeyword,
      ].includes(value.kind)
    )
      return true;
    if (ts.isPrefixUnaryExpression(value))
      return (
        (value.operator === ts.SyntaxKind.MinusToken ||
          value.operator === ts.SyntaxKind.PlusToken) &&
        ts.isNumericLiteral(value.operand)
      );
    if (ts.isArrayLiteralExpression(value))
      return value.elements.every(staticValue);
    if (ts.isObjectLiteralExpression(value)) {
      const fields = staticObjectFields(value);
      return !isNil(fields) && [...fields.values()].every(staticValue);
    }
    if (!ts.isIdentifier(value)) return false;
    // 外部の固定バインディング（アイコン等）を宣言から確認する。
    const alias = checker.getSymbolAtLocation(value);
    if (
      isNil(alias) ||
      (alias.flags & ts.SymbolFlags.Alias) === 0 ||
      typeOnlyAlias(checker, alias)
    )
      return false;
    const symbol = resolve(alias);
    const declaration = constDeclaration(symbol);
    return (
      !isNil(symbol) &&
      !isNil(declaration) &&
      declaration.getSourceFile().isDeclarationFile &&
      program.isSourceFileFromExternalLibrary(declaration.getSourceFile()) &&
      checker.getTypeOfSymbolAtLocation(symbol, declaration).getCallSignatures()
        .length > 0
    );
  };
  const read = (input: ts.Identifier) => {
    const alias = checker.getSymbolAtLocation(input);
    if (
      isNil(alias) ||
      (alias.flags & ts.SymbolFlags.Alias) === 0 ||
      typeOnlyAlias(checker, alias)
    )
      return undefined;
    const symbol = resolve(alias);
    const declaration = constDeclaration(symbol);
    if (
      isNil(symbol) ||
      isNil(declaration) ||
      isNil(declaration.initializer) ||
      !indexedSources.has(declaration.getSourceFile()) ||
      declaration.getSourceFile() === input.getSourceFile() ||
      !ts.isVariableStatement(declaration.parent.parent)
    )
      return undefined;
    const module = checker.getSymbolAtLocation(declaration.getSourceFile());
    if (
      isNil(module) ||
      !checker
        .getExportsOfModule(module)
        .some((exported) => resolve(exported) === symbol)
    )
      return undefined;
    const literal = unwrap(declaration.initializer);
    if (
      !ts.isArrayLiteralExpression(literal) &&
      !ts.isObjectLiteralExpression(literal)
    )
      return undefined;
    let proven = safe.get(declaration);
    if (isNil(proven)) {
      const array = ts.isArrayLiteralExpression(literal);
      proven = staticValue(literal) && onlyReadUses(symbol, array);
      safe.set(declaration, proven);
    }
    return proven ? literal : undefined;
  };
  return {
    read,
    staticValue,
    onlyReadUses,
    safeArrayMethods,
    objectValuesCall: (input: ts.Node) =>
      objectValuesCall(input) && !references().unsafeObjectValues,
  };
};

/** 追加されると描画内容や転送先が変わり、キー単位の未確定では表せないキー。 */
const OPAQUE_KEYS = new Set(['__proto__', 'children', 'key', 'ref', 'render']);

const plainKey = (property: ts.ObjectLiteralElementLike) => {
  if (
    (!ts.isPropertyAssignment(property) &&
      !ts.isShorthandPropertyAssignment(property)) ||
    (ts.isShorthandPropertyAssignment(property) &&
      property.objectAssignmentInitializer)
  )
    return undefined;
  const { name } = property;
  if (!ts.isIdentifier(name) && !ts.isStringLiteral(name)) return undefined;
  const key = name.text;
  if (OPAQUE_KEYS.has(key)) return undefined;
  return key;
};

/**
 * インライン条件式の一方が空のobject literalのとき、他方のliteralを返す。
 * 読めないキーが1つでもあれば全体を不明にする。
 */
const optionalObjectLiteral = (input: ts.Expression) => {
  const expression = unwrap(input);
  if (!ts.isConditionalExpression(expression)) return undefined;
  const whenTrue = unwrap(expression.whenTrue);
  const whenFalse = unwrap(expression.whenFalse);
  if (
    !ts.isObjectLiteralExpression(whenTrue) ||
    !ts.isObjectLiteralExpression(whenFalse)
  )
    return undefined;
  const populated = whenTrue.properties.length === 0 ? whenFalse : whenTrue;
  const empty = populated === whenTrue ? whenFalse : whenTrue;
  if (empty.properties.length !== 0 || populated.properties.length === 0)
    return undefined;
  const keys: string[] = [];
  for (const property of populated.properties) {
    const key = plainKey(property);
    if (isNil(key) || keys.includes(key)) return undefined;
    keys.push(key);
  }
  return { literal: populated, keys };
};

/** coreの供給元検査では、従来通り通常のキーだけを未確定にする。 */
export const optionalObjectSpreadKeys = (input: ts.Expression) => {
  const optional = optionalObjectLiteral(input);
  if (isNil(optional)) return undefined;
  return optional.keys.every((key) => !/^on[A-Z]/u.test(key))
    ? optional.keys
    : undefined;
};

/** データobjectの型のメンバーを未知値として供給し、型にないキーも許容する。 */
export const readDataSpread = (
  checker: ts.TypeChecker,
  input: ts.Expression,
) => {
  if (!ts.isIdentifier(input)) return undefined;
  const type = checker.getTypeAtLocation(input);
  if (
    (type.flags & ts.TypeFlags.Object) === 0 ||
    type.getCallSignatures().length > 0 ||
    type.getConstructSignatures().length > 0 ||
    checker.getIndexInfosOfType(type).length > 0
  )
    return undefined;
  const members = type.getProperties();
  if (members.length === 0) return undefined;
  const result = new Map<string, BoundValue>();
  for (const member of members) {
    if (
      OPAQUE_KEYS.has(member.name) ||
      isNil(member.declarations) ||
      member.declarations.length === 0 ||
      !member.declarations.every(
        (declaration) =>
          (ts.isPropertySignature(declaration) ||
            ts.isPropertyAssignment(declaration) ||
            ts.isShorthandPropertyAssignment(declaration)) &&
          (ts.isIdentifier(declaration.name) ||
            ts.isStringLiteral(declaration.name) ||
            ts.isNumericLiteral(declaration.name)),
      )
    )
      return undefined;
    result.set(member.name, {
      kind: 'unknown',
      node: input.parent,
      // 必須メンバーでも、型から列挙可能なown propertyかは分からない。
      optional: true,
      valueType: checker.getTypeOfSymbolAtLocation(member, input),
    });
  }
  return { attributes: result, unknownKeys: true };
};

const enclosingFunction = (node: ts.Node) => {
  let parent = node.parent;
  while (parent && !ts.isFunctionLike(parent)) parent = parent.parent;
  return parent;
};

/** 括弧・型アサーションなどの透明な包みを外側までたどった式。 */
const outermostExpression = (node: ts.Identifier) => {
  let expression: ts.Node = node;
  while (
    isTransparent(expression.parent) &&
    expression.parent.expression === expression
  )
    expression = expression.parent;
  return expression;
};

export const spreadUse = (node: ts.Identifier) => {
  const expression = outermostExpression(node);
  return (
    ts.isJsxSpreadAttribute(expression.parent) &&
    expression.parent.expression === expression
  );
};

/**
 * JSXの属性の値として渡す使い方（`filters={filters}`）。
 * 要素のpropsは描画のその場で作られ、受け取った部品が動くのは親が返したあとなので、
 * 同じ描画の中で作るほかの要素のspreadの中身を変えない。
 */
const jsxAttributeValueUse = (node: ts.Identifier) => {
  const expression = outermostExpression(node);
  return (
    ts.isJsxExpression(expression.parent) &&
    expression.parent.expression === expression &&
    ts.isJsxAttribute(expression.parent.parent)
  );
};

const bindingName = (declaration: ts.Declaration | undefined) => {
  if (
    declaration &&
    (ts.isVariableDeclaration(declaration) ||
      ts.isBindingElement(declaration) ||
      ts.isParameter(declaration) ||
      ts.isImportSpecifier(declaration) ||
      ts.isImportClause(declaration) ||
      ts.isNamespaceImport(declaration) ||
      ts.isFunctionDeclaration(declaration))
  ) {
    const name = declaration.name;
    if (name && ts.isIdentifier(name)) return name;
  }
  return undefined;
};

/** 通常のown propertyだけを持つJSX専用の定数を、供給時のframeで扱う。 */
export const createObjectSpreadReader = (
  checker: ts.TypeChecker,
  index: SourceIndex,
  constants?: ReturnType<typeof createStaticConstantReader>,
) => {
  const literalFields = new WeakMap<
    ts.ObjectLiteralExpression,
    readonly Field[] | null
  >();
  const spreadOnly = new WeakMap<ts.VariableDeclaration, boolean>();

  const fields = (literal: ts.ObjectLiteralExpression) => {
    const result: Field[] = [];
    for (const property of literal.properties) {
      if (
        !ts.isPropertyAssignment(property) &&
        !ts.isShorthandPropertyAssignment(property)
      )
        return null;
      const { name } = property;
      if (
        (!ts.isIdentifier(name) && !ts.isStringLiteral(name)) ||
        name.text === '__proto__'
      )
        return null;
      if (ts.isPropertyAssignment(property)) {
        result.push({
          name: name.text,
          value: property.initializer,
          source: property,
        });
      } else {
        // shorthandのname自身はproperty symbolなので、同じvalue symbolを指す宣言名を使う。
        const symbol = index.valueSymbol(name);
        const value = bindingName(
          symbol?.valueDeclaration ?? symbol?.declarations?.[0],
        );
        if (
          property.objectAssignmentInitializer ||
          !value ||
          !symbol ||
          checker.getSymbolAtLocation(value) !== symbol
        )
          return null;
        result.push({ name: name.text, value, source: property });
      }
    }
    return result;
  };

  const onlySpreadUses = (
    owner: FunctionNode,
    declaration: ts.VariableDeclaration,
    symbol: ts.Symbol,
  ) => {
    const cached = spreadOnly.get(declaration);
    if (!isNil(cached)) return cached;
    const visit = (node: ts.Node): true | undefined => {
      if (
        ts.isIdentifier(node) &&
        node !== declaration.name &&
        index.valueSymbol(node) === symbol &&
        (enclosingFunction(node) !== owner ||
          !(spreadUse(node) || jsxAttributeValueUse(node)) ||
          node.getStart() < declaration.getEnd())
      )
        return true;
      return ts.forEachChild(node, visit);
    };
    const safe = !visit(owner.body);
    spreadOnly.set(declaration, safe);
    return safe;
  };

  const localLiteral = (node: ts.Identifier, owner: FunctionNode) => {
    const symbol = index.valueSymbol(node);
    const declaration = symbol?.valueDeclaration;
    if (
      !symbol ||
      !declaration ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      (declaration.parent.flags & ts.NodeFlags.Const) === 0 ||
      enclosingFunction(declaration) !== owner ||
      !declaration.initializer
    )
      return undefined;
    const literal = unwrap(declaration.initializer);
    if (
      ts.isObjectLiteralExpression(literal) &&
      onlySpreadUses(owner, declaration, symbol)
    )
      return literal;
    return undefined;
  };

  return (frame: Frame, input: ts.Expression, owner?: FunctionNode) => {
    const expression = unwrap(input);
    const optional = optionalObjectLiteral(expression);
    const literal = !isNil(optional)
      ? optional.literal
      : ts.isObjectLiteralExpression(expression)
        ? expression
        : ts.isIdentifier(expression)
          ? ((isNil(owner) ? undefined : localLiteral(expression, owner)) ??
            constants?.read(expression))
          : undefined;
    if (isNil(literal) || !ts.isObjectLiteralExpression(literal))
      return undefined;
    if (!literalFields.has(literal))
      literalFields.set(literal, fields(literal));
    const attributes = literalFields.get(literal);
    if (!attributes) return undefined;
    return new Map<string, BoundValue>(
      attributes.map(({ name, value, source }) => [
        name,
        {
          kind: 'bound',
          expression: value,
          frame,
          source: index.location(source),
          sourceNode: source,
          ...(!isNil(optional)
            ? {
                optional: true,
                valueType: checker.getTypeAtLocation(value),
              }
            : {}),
        },
      ]),
    );
  };
};
