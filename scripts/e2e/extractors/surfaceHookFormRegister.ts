import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { spreadUse } from './surfaceObjectSpread';
import { createTrustedCalls } from './trustedCalls';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { BoundValue } from './surfaceTypes';

/**
 * react-hook-form の register が返す object のキー（7.x の UseFormRegisterReturn）。
 * register は毎回この形の新しい object を作るので、ほかのキーは実行時にも無い。
 * react-hook-form を上げたら、型の UseFormRegisterReturn とキーを突き合わせる。
 */
const REQUIRED_KEYS = ['onChange', 'onBlur', 'ref', 'name'];
const OPTIONAL_KEYS = [
  'min',
  'max',
  'maxLength',
  'minLength',
  'pattern',
  'required',
  'disabled',
];
/**
 * Controller の field のキー（7.x の ControllerRenderProps）。
 * field は react-hook-form が作る object で、書き換えなければほかのキーは無い。
 */
const FIELD_REQUIRED_KEYS = ['onChange', 'onBlur', 'value', 'name', 'ref'];
const FIELD_OPTIONAL_KEYS = ['disabled'];

type RegisterResult = {
  call: ts.CallExpression;
  excluded: ReadonlySet<string>;
};

/**
 * onChange などの独自の処理を足せる第2引数を渡していないか。
 * 同じ名前を独自の処理つきで登録する別の呼び出しは見ない（未解決は、その呼び出しの入力欄に残る）。
 */
const hasOnlyName = ({ arguments: args }: ts.CallExpression) => {
  const [name] = args;
  return args.length === 1 && !isNil(name) && !ts.isSpreadElement(name);
};

/**
 * const { field } = useController({ … }) の引数に rules が無いと読み取れるか。
 * rules.onChange は field.onChange から呼ばれるので、読み取れなければ到達先を決めない。
 */
const hasNoRules = (declaration: ts.Declaration | undefined) => {
  if (isNil(declaration) || !ts.isBindingElement(declaration)) return false;
  const variable = declaration.parent.parent;
  if (!ts.isVariableDeclaration(variable) || isNil(variable.initializer))
    return false;
  const call = unwrapExpression(variable.initializer);
  if (!ts.isCallExpression(call) || call.arguments.length !== 1) return false;
  const [options] = call.arguments;
  return (
    !isNil(options) &&
    ts.isObjectLiteralExpression(options) &&
    options.properties.every(
      ({ name }) =>
        !isNil(name) && ts.isIdentifier(name) && name.text !== 'rules',
    )
  );
};

/** 代入・delete・増減の対象になっている式か。 */
const isWriteTarget = (node: ts.Expression) => {
  const parent = node.parent;
  return (
    (ts.isBinaryExpression(parent) &&
      parent.left === node &&
      parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment) ||
    ts.isDeleteExpression(parent) ||
    ((ts.isPrefixUnaryExpression(parent) ||
      ts.isPostfixUnaryExpression(parent)) &&
      (parent.operator === ts.SyntaxKind.PlusPlusToken ||
        parent.operator === ts.SyntaxKind.MinusMinusToken))
  );
};

/** register の結果と Controller の field を spread した属性を、返るキーだけで読む。 */
export const createHookFormRegisterReader = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const { isRhfControllerField, isRhfRegisterCall } = createTrustedCalls(
    context,
    index,
  );

  const readRegisterCall = (input: ts.Expression) => {
    const call = unwrapExpression(input);
    return ts.isCallExpression(call) && isRhfRegisterCall(call)
      ? call
      : undefined;
  };

  // 結果は宣言の symbol だけで決まる（frame に依存しない）ので、抽出ごとに覚える。
  const restResults = new Map<ts.Symbol, RegisterResult | undefined>();
  /** const { a, ...rest } = register(...) の rest を、JSX の spread でしか使っていないときの元の呼び出しと除くキー。 */
  const readRest = (input: ts.Identifier) => {
    const symbol = index.valueSymbol(input);
    if (isNil(symbol)) return undefined;
    if (!restResults.has(symbol))
      restResults.set(symbol, readRestResult(symbol));
    return restResults.get(symbol);
  };
  const readRestResult = (symbol: ts.Symbol): RegisterResult | undefined => {
    const declaration = symbol.valueDeclaration;
    if (
      isNil(declaration) ||
      !ts.isBindingElement(declaration) ||
      isNil(declaration.dotDotDotToken) ||
      !ts.isIdentifier(declaration.name) ||
      !ts.isObjectBindingPattern(declaration.parent)
    )
      return undefined;
    const variable = declaration.parent.parent;
    if (
      !ts.isVariableDeclaration(variable) ||
      isNil(variable.initializer) ||
      !ts.isVariableDeclarationList(variable.parent) ||
      (variable.parent.flags & ts.NodeFlags.Const) === 0
    )
      return undefined;
    const call = readRegisterCall(variable.initializer);
    if (isNil(call)) return undefined;
    const excluded = new Set<string>();
    for (const element of declaration.parent.elements) {
      if (element === declaration) continue;
      const property = element.propertyName ?? element.name;
      if (!ts.isIdentifier(property)) return undefined;
      excluded.add(property.text);
    }
    // rest に後からキーを足す書き方を除くため、使い道を JSX の spread だけに限る。
    const name = declaration.name.text;
    const escapes = (node: ts.Node): boolean =>
      (ts.isIdentifier(node) &&
        node !== declaration.name &&
        node.text === name &&
        index.valueSymbol(node) === symbol &&
        !spreadUse(node)) ||
      (ts.forEachChild(node, escapes) ?? false);
    return escapes(declaration.getSourceFile())
      ? undefined
      : { call, excluded };
  };

  // field の参照が JSX の spread とプロパティの読み取りだけか（キーを足す書き方を除く）。
  const fieldReadOnly = new Map<ts.Symbol, boolean>();
  const isReadOnlyField = (input: ts.Identifier) => {
    const symbol = index.valueSymbol(input);
    const declaration = symbol?.valueDeclaration;
    if (isNil(symbol) || isNil(declaration)) return false;
    const cached = fieldReadOnly.get(symbol);
    if (!isNil(cached)) return cached;
    const name = input.text;
    const escapes = (node: ts.Node): boolean =>
      (ts.isIdentifier(node) &&
        node !== ts.getNameOfDeclaration(declaration) &&
        node.text === name &&
        index.valueSymbol(node) === symbol &&
        !spreadUse(node) &&
        !(
          ts.isPropertyAccessExpression(node.parent) &&
          node.parent.expression === node &&
          !isWriteTarget(node.parent)
        )) ||
      (ts.forEachChild(node, escapes) ?? false);
    const readOnly = !escapes(declaration.getSourceFile());
    fieldReadOnly.set(symbol, readOnly);
    return readOnly;
  };

  const attributesOf = (
    node: ts.Node,
    required: readonly string[],
    optional: readonly string[],
    excluded: ReadonlySet<string>,
    hasStateOnChange: boolean,
  ) => {
    const attributes = new Map<string, BoundValue>();
    for (const key of required)
      if (!excluded.has(key))
        attributes.set(
          key,
          // register と field の onChange 自体は入力値の保存と検証だけをする。検証（resolver）や値の購読の先は追わない。
          hasStateOnChange && key === 'onChange'
            ? { kind: 'runtime-local', name: key }
            : { kind: 'unknown', node },
        );
    for (const key of optional)
      if (!excluded.has(key))
        attributes.set(key, { kind: 'unknown', node, optional: true });
    return { attributes };
  };

  return (input: ts.Expression) => {
    const expression = unwrapExpression(input);
    if (
      ts.isIdentifier(expression) &&
      isRhfControllerField(expression) &&
      isReadOnlyField(expression)
    )
      return attributesOf(
        input.parent,
        FIELD_REQUIRED_KEYS,
        FIELD_OPTIONAL_KEYS,
        new Set(),
        hasNoRules(index.valueSymbol(expression)?.valueDeclaration),
      );
    const call = readRegisterCall(expression);
    const result = !isNil(call)
      ? { call, excluded: new Set<string>() }
      : ts.isIdentifier(expression)
        ? readRest(expression)
        : undefined;
    if (isNil(result)) return undefined;
    return attributesOf(
      input.parent,
      REQUIRED_KEYS,
      OPTIONAL_KEYS,
      result.excluded,
      hasOnlyName(result.call),
    );
  };
};
