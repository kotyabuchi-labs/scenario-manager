import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { createProgramParameterCallers } from './localParameterCallers';
import {
  createObjectSpreadReader,
  type createStaticConstantReader,
  optionalObjectSpreadKeys,
} from './surfaceObjectSpread';

import type { SourceContext } from '../source';
import type { FunctionNode, SourceIndex } from '../sourceIndex';
import type { SurfaceEntry } from '../surfaceSchema';
import type { Opening } from './surfaceAdapters';
import type {
  BoundValue,
  Frame,
  ReadLocalCondition,
  ReadProp,
} from './surfaceTypes';

type BoundExpression = Extract<BoundValue, { kind: 'bound' }>;
type SuppliedProps = {
  attributes: Map<string, BoundValue>;
  unknownSource?: ts.Node;
  children: BoundExpression[];
  hasChildren?: boolean;
  textOnlyChild?: ts.JsxText;
};
type PropBinding = { name: string; initializer?: ts.Expression };
/** 要素のイベントの扱い。primary は外から渡す操作、supplementary は部品内の補助。 */
type EventKind = 'unsupported' | 'supplementary' | 'primary';
type RestBinding = { symbol: ts.Symbol; excluded: ReadonlySet<string> };
type ReadSpread = (
  frame: Frame,
  expression: ts.Expression,
) =>
  | {
      attributes: ReadonlyMap<string, BoundValue>;
      unknownKeys?: boolean;
    }
  | undefined;
type FrameProps = {
  owner: FunctionNode;
  supply: SuppliedProps;
  forwardRef?: true;
  forwardRefId?: string;
  object?: ts.Symbol;
  rest?: RestBinding;
  bindings: Map<ts.Symbol, PropBinding>;
  localDestructuring?: ts.Identifier;
  unsafe: Map<ts.Symbol, ts.Node>;
};
const MAX_MEMBER_DEPTH = 32;

/** 呼び出しで作るframeに、引数の評価元と元のmountを保持する。 */
export const createCallFrames = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const callers = createProgramParameterCallers(context, index);
  const scopes = new WeakMap<
    Frame,
    { parent: Frame; values: ReadonlyMap<ts.Symbol, ts.Expression | undefined> }
  >();
  const forCall = (frame: Frame, fn: ts.Node, call: ts.CallExpression) => {
    const values = callers.forCall(fn, call);
    if (isNil(values)) return frame;
    const next = { ...frame };
    scopes.set(next, { parent: frame, values });
    return next;
  };
  const mountFrame = (frame: Frame) => {
    let current = frame;
    for (
      let scope = scopes.get(current);
      !isNil(scope);
      scope = scopes.get(current)
    )
      current = scope.parent;
    return current;
  };
  const readParameter = (
    frame: Frame,
    expression: ts.Expression,
  ): BoundExpression | undefined => {
    if (!ts.isIdentifier(expression)) return undefined;
    const symbol = index.valueSymbol(expression);
    if (isNil(symbol)) return undefined;
    for (
      let scope = scopes.get(frame);
      !isNil(scope);
      scope = scopes.get(scope.parent)
    ) {
      if (!scope.values.has(symbol)) continue;
      const value = scope.values.get(symbol);
      // 未解決の供給でも、外側の同じ関数の引数を流用しない。
      if (isNil(value)) return undefined;
      return {
        kind: 'bound',
        expression: value,
        frame: scope.parent,
        source: index.location(value),
      };
    }
    return undefined;
  };
  return { forCall, mountFrame, readParameter };
};

/** Nextがエラー境界の分割代入に渡すretryだけを供給する。resetはサーバーから取り直さないので、再試行に使わせない。 */
export const rootSuppliedProps = (
  entry: SurfaceEntry,
  node: FunctionNode,
): SuppliedProps => {
  const attributes = new Map<string, BoundValue>();
  const pattern = node.parameters[0]?.name;
  if (
    entry.kind === 'product' &&
    (entry.id.startsWith('error:') || entry.id.startsWith('global-error:')) &&
    !isNil(pattern) &&
    ts.isObjectBindingPattern(pattern) &&
    pattern.elements.some((item) => {
      if (!ts.isIdentifier(item.name) || !isNil(item.dotDotDotToken))
        return false;
      const property = item.propertyName ?? item.name;
      return (
        (ts.isIdentifier(property) || ts.isStringLiteralLike(property)) &&
        property.text === 'retry'
      );
    })
  )
    attributes.set('retry', { kind: 'runtime-local', name: 'retry' });
  return { attributes, children: [], unknownSource: node };
};

/** 参照渡しではなく、その場で読み取る単一のconst分割代入だけを取り出す。 */
const directDestructuring = (
  checker: ts.TypeChecker,
  body: ts.ConciseBody,
  object: ts.Symbol,
  forwardRef: boolean,
) => {
  if (!ts.isBlock(body)) return undefined;
  let result:
    | {
        source: ts.Identifier;
        fields: Map<ts.Symbol, PropBinding>;
        rest?: RestBinding;
      }
    | undefined;
  for (const statement of body.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const list = statement.declarationList;
    for (const declaration of list.declarations) {
      const { initializer: source, name: pattern } = declaration;
      if (
        !source ||
        !ts.isIdentifier(source) ||
        checker.getSymbolAtLocation(source) !== object
      )
        continue;
      if (
        result ||
        !(list.flags & ts.NodeFlags.Const) ||
        list.declarations.length !== 1 ||
        !ts.isObjectBindingPattern(pattern)
      )
        return undefined;
      const names = new Set<string>();
      const fields = new Map<ts.Symbol, PropBinding>();
      let rest: RestBinding | undefined;
      for (const item of pattern.elements) {
        if (forwardRef && !isNil(item.dotDotDotToken)) {
          if (
            !ts.isIdentifier(item.name) ||
            !isNil(item.initializer) ||
            item !== pattern.elements.at(-1)
          )
            return undefined;
          const symbol = checker.getSymbolAtLocation(item.name);
          if (isNil(symbol)) return undefined;
          rest = { symbol, excluded: names };
          continue;
        }
        const property = item.propertyName ?? item.name;
        const fallback = item.initializer;
        if (
          item.dotDotDotToken ||
          !ts.isIdentifier(item.name) ||
          !(ts.isIdentifier(property) || ts.isStringLiteral(property)) ||
          names.has(property.text) ||
          (fallback &&
            !ts.isStringLiteral(fallback) &&
            !ts.isNumericLiteral(fallback) &&
            ![
              ts.SyntaxKind.NullKeyword,
              ts.SyntaxKind.TrueKeyword,
              ts.SyntaxKind.FalseKeyword,
            ].includes(fallback.kind))
        )
          return undefined;
        const symbol = checker.getSymbolAtLocation(item.name);
        if (!symbol || fields.has(symbol)) return undefined;
        names.add(property.text);
        fields.set(symbol, {
          name: property.text,
          ...(fallback ? { initializer: fallback } : {}),
        });
      }
      result = { source, fields, ...(isNil(rest) ? {} : { rest }) };
    }
  }
  return result;
};

const possibleWrites = (
  checker: ts.TypeChecker,
  body: ts.ConciseBody,
  object: ts.Symbol | undefined,
  bindings: FrameProps['bindings'],
  rest?: ts.Symbol,
  knownRead?: ts.Identifier,
  forwardRef = false,
) => {
  const unsafe: FrameProps['unsafe'] = new Map();
  const shouldTrackReceiver = !isNil(knownRead) || forwardRef;
  const unwrapReceiver = (parent: ts.Node) => {
    let receiver = parent;
    while (
      (ts.isParenthesizedExpression(receiver.parent) ||
        ts.isAsExpression(receiver.parent) ||
        ts.isTypeAssertionExpression(receiver.parent) ||
        ts.isNonNullExpression(receiver.parent) ||
        ts.isSatisfiesExpression(receiver.parent)) &&
      receiver.parent.expression === receiver
    )
      receiver = receiver.parent;
    return receiver;
  };
  const write = (target: ts.Node, cause: ts.Node) => {
    const symbol = ts.isIdentifier(target)
      ? checker.getSymbolAtLocation(target)
      : ts.isShorthandPropertyAssignment(target)
        ? checker.getShorthandAssignmentValueSymbol(target)
        : undefined;
    if (
      !isNil(symbol) &&
      (symbol === object ||
        bindings.has(symbol) ||
        (forwardRef && symbol === rest))
    )
      unsafe.set(symbol, cause);
    ts.forEachChild(target, (child) => write(child, cause));
  };
  const visit = (node: ts.Node) => {
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    )
      write(node.left, node);
    if (ts.isDeleteExpression(node)) write(node.expression, node);
    if (
      forwardRef &&
      (ts.isForInStatement(node) || ts.isForOfStatement(node)) &&
      !ts.isVariableDeclarationList(node.initializer)
    )
      write(node.initializer, node);
    if (
      (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
      (node.operator === ts.SyntaxKind.PlusPlusToken ||
        node.operator === ts.SyntaxKind.MinusMinusToken)
    )
      write(node.operand, node);
    if (
      !isNil(object) &&
      ts.isIdentifier(node) &&
      (shouldTrackReceiver && ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node)) === object &&
      node !== knownRead
    ) {
      const parent = node.parent;
      const isMember =
        (ts.isPropertyAccessExpression(parent) ||
          ts.isElementAccessExpression(parent)) &&
        parent.expression === node;
      const receiver = shouldTrackReceiver ? unwrapReceiver(parent) : parent;
      const invokedWithReceiver =
        shouldTrackReceiver &&
        ((ts.isCallExpression(receiver.parent) &&
          receiver.parent.expression === receiver) ||
          (ts.isTaggedTemplateExpression(receiver.parent) &&
            receiver.parent.tag === receiver));
      const isSpread =
        forwardRef &&
        ts.isJsxSpreadAttribute(parent) &&
        parent.expression === node;
      if ((!isMember && !isSpread) || invokedWithReceiver)
        unsafe.set(object, node);
    }
    if (
      !isNil(rest) &&
      ts.isIdentifier(node) &&
      (forwardRef && ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node)) === rest &&
      !(ts.isJsxSpreadAttribute(node.parent) && node.parent.expression === node)
    ) {
      const parent = node.parent;
      const isDeclaration = ts.isBindingElement(parent) && parent.name === node;
      const isMember =
        (ts.isPropertyAccessExpression(parent) ||
          ts.isElementAccessExpression(parent)) &&
        parent.expression === node;
      const receiver = unwrapReceiver(parent);
      const invoked =
        (ts.isCallExpression(receiver.parent) &&
          receiver.parent.expression === receiver) ||
        (ts.isTaggedTemplateExpression(receiver.parent) &&
          receiver.parent.tag === receiver);
      if (!forwardRef || (!isDeclaration && (!isMember || invoked)))
        unsafe.set(rest, node);
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return unsafe;
};

/** JSX属性の出現順を保ち、spreadより後ろの明示属性だけで上書きを確定する。 */
export const suppliedProps = (
  opening: Opening,
  children: readonly ts.JsxChild[],
  frame: Frame,
  index: SourceIndex,
  readSpread?: ReadSpread,
): SuppliedProps => {
  const bind = (expression: ts.Expression, node: ts.Node): BoundExpression => ({
    kind: 'bound',
    expression,
    frame,
    source: index.location(node),
  });
  const attributes = new Map<string, BoundValue>();
  let lastSpread: ts.JsxSpreadAttribute | undefined;
  for (const property of opening.attributes.properties) {
    if (ts.isJsxSpreadAttribute(property)) {
      const forwarded = readSpread?.(frame, property.expression);
      if (!isNil(forwarded)) {
        if (forwarded.unknownKeys) {
          // 構造的部分型では、型にないキーも実行時に存在し得る。
          const previousKeys = new Set(attributes.keys());
          const previousUnknown = !isNil(lastSpread);
          attributes.clear();
          lastSpread = property;
          for (const [name, value] of forwarded.attributes) {
            // 型はown propertyの存在を保証しないので、以前の値が残る可能性も保つ。
            attributes.set(
              name,
              previousUnknown || previousKeys.has(name)
                ? { kind: 'unknown', node: property }
                : value,
            );
          }
          continue;
        }
        for (const [name, value] of forwarded.attributes) {
          if (
            (value.kind === 'bound' || value.kind === 'unknown') &&
            value.optional
          ) {
            // 条件付きの上書きは、前の供給値を残す可能性もある。
            attributes.set(
              name,
              attributes.has(name) || !isNil(lastSpread)
                ? { kind: 'unknown', node: property }
                : value.kind === 'bound'
                  ? {
                      ...value,
                      sourceNode:
                        !isNil(value.sourceNode) &&
                        ts.isJsxSpreadAttribute(value.sourceNode)
                          ? value.sourceNode
                          : property,
                    }
                  : value,
            );
          } else attributes.set(name, value);
        }
        continue;
      }
      const optionalKeys = optionalObjectSpreadKeys(property.expression);
      if (isNil(optionalKeys)) {
        attributes.clear();
        lastSpread = property;
      } else {
        for (const key of optionalKeys)
          attributes.set(key, { kind: 'unknown', node: property });
      }
      continue;
    }
    if (!ts.isIdentifier(property.name)) continue;
    const value = property.initializer;
    const expression =
      !isNil(value) && ts.isJsxExpression(value) ? value.expression : value;
    attributes.set(
      property.name.text,
      isNil(expression)
        ? { kind: 'unknown', node: property }
        : bind(expression, property),
    );
  }
  const rendered = children.flatMap((child) => {
    if (ts.isJsxText(child)) return [];
    const expression = ts.isJsxExpression(child) ? child.expression : child;
    return isNil(expression) ? [] : [bind(expression, child)];
  });
  const textChild =
    rendered.length === 0
      ? children.find(
          (child): child is ts.JsxText =>
            ts.isJsxText(child) && child.text.trim().length > 0,
        )
      : undefined;
  return {
    attributes,
    children: rendered,
    hasChildren: rendered.length > 0 || !isNil(textChild),
    ...(isNil(textChild) ? {} : { textOnlyChild: textChild }),
    ...(isNil(lastSpread) ? {} : { unknownSource: lastSpread }),
  };
};

/** 省略・不明・明示値を分離し、単一の子式だけをcallback参照へ公開する。 */
export const suppliedValue = (
  supply: SuppliedProps,
  name: string,
  forwardRef = false,
): BoundValue => {
  if (name === 'children') {
    const child = supply.children[0];
    if (!isNil(child))
      return supply.children.length === 1
        ? child
        : { kind: 'unknown', node: child.expression };
    // forwardRefの条件判定では文字だけの子も省略扱いにならないようにする。
    if (!isNil(supply.textOnlyChild))
      return forwardRef
        ? { kind: 'unknown', node: supply.textOnlyChild }
        : { kind: 'absent' };
  }
  const attribute = supply.attributes.get(name);
  // 存在が未確定の値を、常に供給される値として評価しない。
  if (attribute?.kind === 'bound' && attribute.optional)
    return {
      kind: 'unknown',
      node: attribute.sourceNode ?? attribute.expression,
      optional: true,
      ...(isNil(attribute.valueType) ? {} : { valueType: attribute.valueType }),
    };
  return (
    attribute ??
    (isNil(supply.unknownSource)
      ? { kind: 'absent' }
      : { kind: 'unknown', node: supply.unknownSource })
  );
};

/** objectを渡すpropsのメンバーも、その供給元frameだけから読み取る。 */
export const readSuppliedMember = (
  frame: Frame,
  input: ts.Expression,
  readProp: ReadProp,
  readMember: (value: BoundExpression, key: string) => BoundValue | undefined,
  depth = 0,
): BoundValue | undefined => {
  const expression = unwrapExpression(input);
  if (
    depth >= MAX_MEMBER_DEPTH ||
    !ts.isPropertyAccessExpression(expression) ||
    expression.questionDotToken
  )
    return undefined;
  const receiver = expression.expression;
  let value =
    readProp(frame, receiver) ??
    readSuppliedMember(frame, receiver, readProp, readMember, depth + 1);
  if (isNil(value)) return undefined;
  const seen = new Set<ts.Expression>();
  while (value.kind === 'bound') {
    if (seen.has(value.expression)) break;
    seen.add(value.expression);
    const relay: BoundValue | undefined =
      readProp(value.frame, value.expression) ??
      readSuppliedMember(
        value.frame,
        value.expression,
        readProp,
        readMember,
        depth + 1,
      );
    if (!isNil(relay)) {
      value = relay;
      continue;
    }
    const member = readMember(value, expression.name.text);
    if (!isNil(member)) return member;
    break;
  }
  return { kind: 'unknown', node: input };
};

/** prop参照は第1引数の実symbolだけを読む。供給側のframeを保つ。 */
export const createSurfaceProps = (
  checker: ts.TypeChecker,
  index: SourceIndex,
  constants?: ReturnType<typeof createStaticConstantReader>,
) => {
  const frames = new WeakMap<Frame, FrameProps>();
  const readObjectSpread = createObjectSpreadReader(checker, index, constants);
  const normalTemplates = new WeakMap<
    FunctionNode,
    Omit<FrameProps, 'supply'>
  >();
  const forwardRefTemplates = new WeakMap<
    FunctionNode,
    Omit<FrameProps, 'supply'>
  >();
  const templateFor = (node: FunctionNode, forwardRef = false) => {
    const templates = forwardRef ? forwardRefTemplates : normalTemplates;
    const cached = templates.get(node);
    if (!isNil(cached)) return cached;
    const bindings: FrameProps['bindings'] = new Map();
    const name = node.parameters[0]?.name;
    const object =
      !isNil(name) && ts.isIdentifier(name)
        ? checker.getSymbolAtLocation(name)
        : undefined;
    if (!isNil(name) && ts.isObjectBindingPattern(name)) {
      for (const item of name.elements) {
        if (!ts.isIdentifier(item.name) || !isNil(item.dotDotDotToken))
          continue;
        const property = item.propertyName ?? item.name;
        if (!ts.isIdentifier(property) && !ts.isStringLiteralLike(property))
          continue;
        const symbol = checker.getSymbolAtLocation(item.name);
        if (!isNil(symbol))
          bindings.set(symbol, {
            name: property.text,
            ...(isNil(item.initializer)
              ? {}
              : { initializer: item.initializer }),
          });
      }
    }
    const excluded = new Set<string>();
    let rest: RestBinding | undefined;
    if (!isNil(name) && ts.isObjectBindingPattern(name)) {
      for (const item of name.elements) {
        if (!isNil(item.dotDotDotToken) && ts.isIdentifier(item.name)) {
          const symbol = checker.getSymbolAtLocation(item.name);
          if (!isNil(symbol)) rest = { symbol, excluded };
          break;
        }
        const property = item.propertyName ?? item.name;
        if (!ts.isIdentifier(property) && !ts.isStringLiteralLike(property))
          break;
        excluded.add(property.text);
      }
    }
    const local = isNil(object)
      ? undefined
      : directDestructuring(checker, node.body, object, forwardRef);
    if (!isNil(local) && !isNil(local.rest)) rest = local.rest;
    if (local)
      for (const [symbol, field] of local.fields) bindings.set(symbol, field);
    const unsafe = possibleWrites(
      checker,
      node.body,
      object,
      bindings,
      rest?.symbol,
      local?.source,
      forwardRef,
    );
    const escaped = object && unsafe.get(object);
    if (local && escaped)
      for (const symbol of local.fields.keys()) unsafe.set(symbol, escaped);
    const template = {
      owner: node,
      ...(forwardRef ? { forwardRef: true as const } : {}),
      bindings,
      unsafe,
      ...(local ? { localDestructuring: local.source } : {}),
      ...(isNil(object) ? {} : { object }),
      ...(isNil(rest) ? {} : { rest }),
    };
    templates.set(node, template);
    return template;
  };
  /** forwardRefのrenderで、受け取った属性を加工せずに渡す形だけを認定する。 */
  const checkForwarding = (
    node: FunctionNode,
    eventKind: (opening: Opening, name: string) => EventKind,
  ) => {
    const template = templateFor(node, true);
    if (template.unsafe.size > 0) return false;
    const parameter = node.parameters[0];
    if (
      isNil(parameter) ||
      !isNil(parameter.initializer) ||
      !isNil(parameter.dotDotDotToken) ||
      (!ts.isIdentifier(parameter.name) &&
        (!ts.isObjectBindingPattern(parameter.name) ||
          parameter.name.elements.some(
            (element) =>
              !ts.isIdentifier(element.name) ||
              (!isNil(element.propertyName) &&
                !ts.isIdentifier(element.propertyName) &&
                !ts.isStringLiteralLike(element.propertyName)),
          )))
    )
      return false;
    const isObject = (expression: ts.Expression) => {
      const symbol = index.valueSymbol(expression);
      return (
        !isNil(symbol) &&
        (symbol === template.object || symbol === template.rest?.symbol)
      );
    };
    const isDirectProp = (expression: ts.Expression) => {
      if (ts.isIdentifier(expression)) {
        const symbol = index.valueSymbol(expression);
        return !isNil(symbol) && template.bindings.has(symbol);
      }
      if (
        !ts.isPropertyAccessExpression(expression) ||
        !isNil(expression.questionDotToken) ||
        !ts.isIdentifier(expression.expression)
      )
        return false;
      const symbol = index.valueSymbol(expression.expression);
      return (
        !isNil(symbol) &&
        (symbol === template.object ||
          (!isNil(template.rest) &&
            symbol === template.rest.symbol &&
            !template.rest.excluded.has(expression.name.text)))
      );
    };
    const readsProps = (handler: ts.ArrowFunction) => {
      let found = false;
      const scan = (child: ts.Node) => {
        if (found) return;
        if (ts.isIdentifier(child)) {
          const symbol = index.valueSymbol(child);
          if (
            !isNil(symbol) &&
            (symbol === template.object ||
              symbol === template.rest?.symbol ||
              template.bindings.has(symbol))
          )
            found = true;
        }
        ts.forEachChild(child, scan);
      };
      scan(handler.body);
      return found;
    };
    /**
     * 部品の中だけで完結する補助の操作なら、外から渡す値の転送を妨げない。
     * 未対応のイベントは診断へ渡す。補助のイベントは、同じ要素へ props を
     * 転送せず、handler が props を読まないときだけ許す。
     */
    const isLocalAuxiliary = (
      attributes: ts.JsxAttributes,
      kind: EventKind,
      handler: ts.ArrowFunction,
    ) => {
      if (kind === 'unsupported') return true;
      if (kind === 'primary' || readsProps(handler)) return false;
      const forwardsProps = attributes.properties.some(
        (property) =>
          ts.isJsxSpreadAttribute(property) &&
          ts.isIdentifier(property.expression) &&
          isObject(property.expression),
      );
      return !forwardsProps;
    };
    let safe = true;
    const visit = (child: ts.Node) => {
      if (ts.isJsxSpreadAttribute(child)) {
        if (!ts.isIdentifier(child.expression) || !isObject(child.expression))
          safe = false;
      }
      if (
        ts.isJsxAttribute(child) &&
        ts.isIdentifier(child.name) &&
        /^on[A-Z]/u.test(child.name.text)
      ) {
        const value = child.initializer;
        const expression =
          !isNil(value) && ts.isJsxExpression(value)
            ? value.expression
            : undefined;
        if (isNil(expression)) safe = false;
        else if (!isDirectProp(expression)) {
          // 部品内の補助操作は既存のイベント診断へ渡す。
          // propsを包む式や別の値に置き換える式は中継とみなさない。
          const declaration = ts.isIdentifier(expression)
            ? index.valueSymbol(expression)?.valueDeclaration
            : undefined;
          if (
            isNil(declaration) ||
            !ts.isVariableDeclaration(declaration) ||
            isNil(declaration.initializer) ||
            !ts.isArrowFunction(declaration.initializer) ||
            declaration.getSourceFile() !== node.getSourceFile() ||
            declaration.pos < node.pos ||
            declaration.end > node.end ||
            !isLocalAuxiliary(
              child.parent,
              eventKind(child.parent.parent, child.name.text),
              declaration.initializer,
            )
          )
            safe = false;
        }
      }
      if (safe) ts.forEachChild(child, visit);
    };
    visit(node.body);
    return safe;
  };
  const forwarding = new WeakMap<FunctionNode, boolean>();
  const canForward = (
    node: FunctionNode,
    eventKind: (opening: Opening, name: string) => EventKind,
  ) => {
    const cached = forwarding.get(node);
    if (!isNil(cached)) return cached;
    const safe = checkForwarding(node, eventKind);
    forwarding.set(node, safe);
    return safe;
  };
  const register = (
    frame: Frame,
    node: FunctionNode,
    supply: SuppliedProps,
    forwardRefId?: string,
  ) => {
    frames.set(frame, {
      ...templateFor(node, !isNil(forwardRefId)),
      supply,
      ...(isNil(forwardRefId) ? {} : { forwardRefId }),
    });
  };
  const reference = (
    frame: Frame,
    input: ts.Expression,
  ):
    | { state: FrameProps; property: PropBinding; symbol: ts.Symbol }
    | undefined => {
    const state = frames.get(frame);
    if (isNil(state)) return undefined;
    const expression = unwrapExpression(input);
    if (
      ts.isPropertyAccessExpression(expression) &&
      ts.isIdentifier(expression.expression) &&
      (!state.forwardRef || isNil(expression.questionDotToken))
    ) {
      const symbol = checker.getSymbolAtLocation(expression.expression);
      if (
        !isNil(symbol) &&
        (symbol === state.object ||
          (state.forwardRef &&
            !isNil(state.rest) &&
            symbol === state.rest.symbol &&
            !state.rest.excluded.has(expression.name.text)))
      )
        return { state, property: { name: expression.name.text }, symbol };
    }
    // 省略記法で渡した引数も、値を供給するpropsの束縛に対応付ける。
    const symbol = ts.isIdentifier(expression)
      ? index.valueSymbol(expression)
      : undefined;
    if (
      state.localDestructuring &&
      expression.getStart() < state.localDestructuring.getEnd()
    )
      return undefined;
    const property = isNil(symbol) ? undefined : state.bindings.get(symbol);
    return isNil(property) || isNil(symbol)
      ? undefined
      : { state, property, symbol };
  };
  const readProp: ReadProp = (frame, expression) => {
    const match = reference(frame, expression);
    if (isNil(match)) return undefined;
    const { state, property, symbol } = match;
    const unsafe = state.unsafe.get(symbol);
    if (!isNil(unsafe)) return { kind: 'unknown', node: unsafe };
    const value = suppliedValue(state.supply, property.name, state.forwardRef);
    if (
      !isNil(property.initializer) &&
      value.kind === 'unknown' &&
      value.optional
    )
      return { kind: 'unknown', node: value.node };
    if (
      isNil(property.initializer) ||
      value.kind === 'unknown' ||
      value.kind === 'runtime-local'
    )
      return value;
    if (value.kind === 'bound') {
      const supplied = unwrapExpression(value.expression);
      const isUndefined =
        ts.isVoidExpression(supplied) ||
        (ts.isIdentifier(supplied) &&
          supplied.text === 'undefined' &&
          isNil(checker.getSymbolAtLocation(supplied)?.valueDeclaration));
      if (
        ts.isStringLiteralLike(supplied) ||
        ts.isNumericLiteral(supplied) ||
        supplied.kind === ts.SyntaxKind.TrueKeyword ||
        supplied.kind === ts.SyntaxKind.FalseKeyword
      )
        return value;
      if (!isUndefined) {
        const type = checker.getTypeAtLocation(supplied);
        const possibilities = type.isUnion() ? type.types : [type];
        const uncertain = possibilities.some(
          (item) =>
            (item.flags &
              (ts.TypeFlags.Any |
                ts.TypeFlags.Unknown |
                ts.TypeFlags.Undefined |
                ts.TypeFlags.Void)) !==
            0,
        );
        return uncertain ? { kind: 'unknown', node: supplied } : value;
      }
    }
    return {
      kind: 'bound',
      expression: property.initializer,
      frame,
      source: index.location(property.initializer),
    };
  };
  const readLocalCondition: ReadLocalCondition = (frame, input) => {
    const state = frames.get(frame);
    if (!state?.localDestructuring || !ts.isIdentifier(input)) return undefined;
    const declaration = checker.getSymbolAtLocation(input)?.valueDeclaration;
    if (
      !declaration ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) ||
      !ts.isVariableStatement(declaration.parent.parent) ||
      declaration.parent.parent.parent !== state.owner.body ||
      declaration.getEnd() > input.getStart() ||
      !declaration.initializer ||
      !ts.isBinaryExpression(declaration.initializer)
    )
      return undefined;
    const comparison = declaration.initializer;
    const op = comparison.operatorToken.kind;
    if (
      !(
        op === ts.SyntaxKind.EqualsEqualsEqualsToken ||
        op === ts.SyntaxKind.ExclamationEqualsEqualsToken
      ) ||
      !ts.isIdentifier(comparison.left) ||
      !ts.isStringLiteral(comparison.right)
    )
      return undefined;
    const value = readProp(frame, comparison.left);
    if (value?.kind !== 'bound' || !ts.isStringLiteral(value.expression))
      return undefined;
    return {
      value:
        (value.expression.text === comparison.right.text) ===
        (op === ts.SyntaxKind.EqualsEqualsEqualsToken),
      source: comparison,
    };
  };
  const readChildren = (frame: Frame, expression: ts.Expression) => {
    const match = reference(frame, expression);
    return match?.property.name === 'children' &&
      !match.state.unsafe.has(match.symbol) &&
      match.state.supply.children.length > 0
      ? match.state.supply.children
      : undefined;
  };
  const propName = (frame: Frame, expression: ts.Expression) =>
    reference(frame, expression)?.property.name;
  const withMounts = (frame: Frame, mountSiteIds: readonly string[]): Frame => {
    const next = { ...frame, mountSiteIds };
    const state = frames.get(frame);
    if (!isNil(state)) frames.set(next, state);
    return next;
  };
  /** 静的なliteral、または外へ逃げていないprops restを展開する。 */
  const readSpread: ReadSpread = (frame, input) => {
    const expression = unwrapExpression(input);
    const state = frames.get(frame);
    if (isNil(state)) return undefined;
    const knownObject = readObjectSpread(frame, input, state.owner);
    if (!isNil(knownObject)) return { attributes: knownObject };
    const symbol = ts.isIdentifier(expression)
      ? checker.getSymbolAtLocation(expression)
      : undefined;
    const excluded =
      !isNil(symbol) && !isNil(state.rest) && symbol === state.rest.symbol
        ? state.rest.excluded
        : state.forwardRef && !isNil(symbol) && symbol === state.object
          ? new Set<string>()
          : undefined;
    if (
      isNil(symbol) ||
      isNil(excluded) ||
      state.unsafe.has(symbol) ||
      !isNil(state.supply.unknownSource) ||
      (!state.forwardRef &&
        state.supply.hasChildren &&
        !excluded.has('children'))
    )
      return undefined;
    const attributes = new Map(
      [...state.supply.attributes].filter(
        ([key]) => key !== 'key' && !excluded.has(key),
      ),
    );
    if (
      state.forwardRef &&
      state.supply.hasChildren &&
      !excluded.has('children')
    ) {
      attributes.set('children', suppliedValue(state.supply, 'children', true));
    }
    return { attributes };
  };
  return {
    register,
    canForward,
    isForwardRef: (frame: Frame) => frames.get(frame)?.forwardRef === true,
    forwardRefId: (frame: Frame) => frames.get(frame)?.forwardRefId,
    readProp,
    readLocalCondition,
    readChildren,
    propName,
    withMounts,
    readSpread,
  };
};

export type { BoundExpression, EventKind, SuppliedProps };
