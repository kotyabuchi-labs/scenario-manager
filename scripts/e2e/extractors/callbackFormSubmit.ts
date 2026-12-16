import { isNil } from 'ramda';
import ts from 'typescript';

import { inlineFunction } from './callbackTruth';
import { unwrapExpression } from './dependencyProvenance';
import { MAX_ALIAS_DEPTH } from './trustedCalls';

import type { createCallbackAdapters } from './callbackAdapters';
import type { Candidate } from './surfaceTypes';

type RhfAdapters = Pick<
  ReturnType<typeof createCallbackAdapters>,
  'alias' | 'callKind' | 'isReassigned'
>;

/** 再代入されていない const の別名だけをたどる。 */
const followSubmitAliases = (input: ts.Expression, adapters: RhfAdapters) => {
  let value = unwrapExpression(input);
  for (let depth = 0; depth < MAX_ALIAS_DEPTH; depth++) {
    const alias = adapters.alias(value);
    if (isNil(alias)) return value;
    if (adapters.isReassigned(value)) return undefined;
    value = unwrapExpression(alias);
  }
  return undefined;
};

/** 正規の handleSubmit に渡した検証コールバックを確認する。 */
export const readRhfFactory = (
  call: ts.CallExpression,
  adapters: RhfAdapters,
) => {
  if (
    ts.isOptionalChain(call) ||
    adapters.callKind(call.expression) !== 'rhf' ||
    call.arguments.length < 1 ||
    call.arguments.length > 2 ||
    call.arguments.some(ts.isSpreadElement)
  )
    return undefined;
  const callee = followSubmitAliases(call.expression, adapters);
  if (
    isNil(callee) ||
    (ts.isIdentifier(callee) && adapters.isReassigned(callee))
  )
    return undefined;
  return call;
};

/** handleSubmit の戻り値を直接、または const に保存して呼ぶ形を読む。 */
export const readRhfInvocation = (
  call: ts.CallExpression,
  adapters: RhfAdapters,
) => {
  if (
    ts.isOptionalChain(call) ||
    call.arguments.length > 1 ||
    call.arguments.some(ts.isSpreadElement)
  )
    return undefined;
  const factory = followSubmitAliases(call.expression, adapters);
  return !isNil(factory) && ts.isCallExpression(factory)
    ? readRhfFactory(factory, adapters)
    : undefined;
};

const readEventMethods = (
  checker: ts.TypeChecker,
  handler: ts.ArrowFunction | ts.FunctionExpression,
) => {
  const methods = new Set<ts.CallExpression>();
  const [parameter] = handler.parameters;
  if (isNil(parameter) || !ts.isIdentifier(parameter.name)) return methods;
  const event = checker.getSymbolAtLocation(parameter.name);
  if (isNil(event)) return methods;

  let escaped = false;
  const visit = (node: ts.Node) => {
    // 直接eval内の参照や代入はチェッカーから見えない。
    if (ts.isIdentifier(node) && node.text === 'eval') escaped = true;
    if (
      ts.isIdentifier(node) &&
      (checker.getSymbolAtLocation(node) === event ||
        (ts.isShorthandPropertyAssignment(node.parent) &&
          checker.getShorthandAssignmentValueSymbol(node.parent) === event))
    ) {
      const access = node.parent;
      const call = access.parent;
      if (
        ts.isPropertyAccessExpression(access) &&
        access.expression === node &&
        !ts.isOptionalChain(access) &&
        ['preventDefault', 'stopPropagation'].includes(access.name.text) &&
        ts.isCallExpression(call) &&
        call.expression === access &&
        !ts.isOptionalChain(call) &&
        call.arguments.length === 0
      )
        methods.add(call);
      else escaped = true;
    }
    ts.forEachChild(node, visit);
  };
  visit(handler.body);
  if (escaped) methods.clear();
  return methods;
};

/** intrinsic formの直接ハンドラー末尾にある、無引数のRHF送信だけを認定する。 */
export const readTerminalFormSubmit = (
  checker: ts.TypeChecker,
  { site, value }: Candidate,
  adapters: Pick<
    ReturnType<typeof createCallbackAdapters>,
    'alias' | 'isDirectFormHandleSubmit' | 'isReassigned'
  >,
) => {
  if (
    site.kind !== 'interaction' ||
    site.event !== 'submit' ||
    site.tag !== 'intrinsic:form' ||
    value.kind !== 'bound'
  )
    return undefined;
  const { expression } = value;
  const container = expression.parent;
  if (!ts.isJsxExpression(container)) return undefined;
  const attribute = container.parent;
  if (
    !ts.isJsxAttribute(attribute) ||
    !ts.isIdentifier(attribute.name) ||
    attribute.name.text !== 'onSubmit'
  )
    return undefined;
  const opening = attribute.parent.parent;
  if (
    (!ts.isJsxOpeningElement(opening) &&
      !ts.isJsxSelfClosingElement(opening)) ||
    !ts.isIdentifier(opening.tagName) ||
    opening.tagName.text !== 'form'
  )
    return undefined;

  const handler = adapters.alias(expression) ?? expression;
  if (
    !inlineFunction(handler) ||
    !ts.isBlock(handler.body) ||
    adapters.isReassigned(expression)
  )
    return undefined;
  const [event] = handler.parameters;
  if (
    handler.parameters.length > 1 ||
    (!isNil(event) &&
      (!ts.isIdentifier(event.name) ||
        event.initializer ||
        event.dotDotDotToken))
  )
    return undefined;

  const tail = handler.body.statements.at(-1);
  if (
    isNil(tail) ||
    !ts.isExpressionStatement(tail) ||
    !ts.isVoidExpression(tail.expression)
  )
    return undefined;
  const invocation = tail.expression.expression;
  if (
    !ts.isCallExpression(invocation) ||
    ts.isOptionalChain(invocation) ||
    invocation.arguments.length !== 0
  )
    return undefined;
  const factory = invocation.expression;
  if (
    !ts.isCallExpression(factory) ||
    ts.isOptionalChain(factory) ||
    factory.arguments.length !== 1 ||
    !adapters.isDirectFormHandleSubmit(factory.expression)
  )
    return undefined;
  const [valid] = factory.arguments;
  if (isNil(valid) || !inlineFunction(valid)) return undefined;
  return {
    handler,
    invocation,
    valid,
    eventMethods: readEventMethods(checker, handler),
  };
};
