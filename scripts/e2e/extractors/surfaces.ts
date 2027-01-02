import { isNil } from 'ramda';
import ts from 'typescript';

import { unwrapExpression } from './dependencyProvenance';
import { createReactContextValues } from './reactContextValues';
import {
  createSurfaceAdapters,
  exitCompleteEvent,
  functionReturns,
} from './surfaceAdapters';
import { changesBinding, createArrayMapReader } from './surfaceArrayMap';
import { createConditionalArkAliasReader } from './surfaceConditionalArk';
import { createHookFormRegisterReader } from './surfaceHookFormRegister';
import { createImageFallbackReader } from './surfaceImageFallback';
import { jsxAttributeName, logicalRenderOperators } from './surfaceLocator';
import {
  createStaticConstantReader,
  readDataSpread,
  staticObjectFields,
} from './surfaceObjectSpread';
import {
  createSurfaceProps,
  rootSuppliedProps,
  suppliedProps,
  suppliedValue,
} from './surfaceProps';
import { createSurfaceSites } from './surfaceSites';

import type { FunctionNode } from '../sourceIndex';
import type {
  SurfaceEndpoint,
  SurfaceEntry,
  SurfaceFlowStep,
  SurfaceSite,
} from '../surfaceSchema';
import type { Opening } from './surfaceAdapters';
import type { BoundExpression, SuppliedProps } from './surfaceProps';
import type {
  BoundValue,
  Candidate,
  Frame,
  SurfaceExtraction,
  SurfaceExtractionInput,
} from './surfaceTypes';

const MAX_RENDER_DEPTH = 40;
const MAX_RENDER_VISITS = 8_000;
type Visit = {
  entry: SurfaceEntry;
  frame: Frame;
  flow: readonly SurfaceFlowStep[];
  /**
   * 祖先で部品を描画した「JSX の場所と、そのときの直近の mount」の組。
   * 外から渡した入れ子の同じ部品は mount が違うので循環にせず、
   * 同じ mount から同じ場所を描画し直すときだけ循環とする。
   */
  ancestors: ReadonlySet<string>;
  inDrawer?: true;
};

/** 評価すると必ず真になる構文（JSX・object・配列・関数・class）。 */
const alwaysTruthy = (node: ts.Expression) =>
  ts.isJsxElement(node) ||
  ts.isJsxSelfClosingElement(node) ||
  ts.isJsxFragment(node) ||
  ts.isObjectLiteralExpression(node) ||
  ts.isArrayLiteralExpression(node) ||
  ts.isArrowFunction(node) ||
  ts.isFunctionExpression(node) ||
  ts.isClassExpression(node);

const siteEndpoint = (site: SurfaceSite): SurfaceEndpoint => ({
  kind: 'site',
  siteId: site.id,
});

const emptyRender = (node: ts.Expression) =>
  ts.isStringLiteralLike(node) ||
  ts.isNumericLiteral(node) ||
  node.kind === ts.SyntaxKind.FalseKeyword ||
  node.kind === ts.SyntaxKind.TrueKeyword ||
  node.kind === ts.SyntaxKind.NullKeyword;

// ArkはDescriptionの属性を唯一の子へ合成する。転送先と上書き可能な属性を限定する。
const isPassiveDrawerDescription = (
  opening: Opening,
  children: readonly ts.JsxChild[],
) => {
  const [asChild] = opening.attributes.properties;
  if (
    opening.attributes.properties.length !== 1 ||
    isNil(asChild) ||
    !ts.isJsxAttribute(asChild) ||
    jsxAttributeName(asChild.name) !== 'asChild' ||
    (!isNil(asChild.initializer) &&
      (!ts.isJsxExpression(asChild.initializer) ||
        asChild.initializer.expression?.kind !== ts.SyntaxKind.TrueKeyword))
  )
    return false;

  const slots = children.filter(
    // 改行を含まない空白は、JSXで実際に子として渡される。
    (child) =>
      !ts.isJsxText(child) || !/^[\t \r\n]*[\r\n][\t \r\n]*$/u.test(child.text),
  );
  const [slot] = slots;
  if (slots.length !== 1 || isNil(slot)) return false;

  const child = ts.isJsxElement(slot) ? slot.openingElement : slot;
  return (
    (ts.isJsxOpeningElement(child) || ts.isJsxSelfClosingElement(child)) &&
    ts.isIdentifier(child.tagName) &&
    child.tagName.text === 'div' &&
    child.attributes.properties.length <= 1 &&
    child.attributes.properties.every(
      (property) =>
        ts.isJsxAttribute(property) &&
        jsxAttributeName(property.name) === 'className',
    )
  );
};

/** 最後に現れた piece だけを除く。 */
const withoutLast = (pieces: readonly string[], piece: string) => {
  const index = pieces.lastIndexOf(piece);
  return index < 0 ? [...pieces] : pieces.toSpliced(index, 1);
};

/** ASTと供給側のframeを分け、描画が到達した操作だけをcallback解決へ渡す。 */
export const extractSurfaces = ({
  context,
  index,
  roots,
}: SurfaceExtractionInput): SurfaceExtraction => {
  const constants = createStaticConstantReader(context);
  const props = createSurfaceProps(context.checker, index, constants);
  const readHookFormRegister = createHookFormRegisterReader(context, index);
  // mountの供給元から確定できる属性を優先し、react-hook-form の register の結果は返るキーだけで読み、
  // 解けないデータのspreadは型で分かるメンバーだけを未知値で補う。
  const readSpread: typeof props.readSpread = (frame, expression) =>
    props.readSpread(frame, expression) ??
    readHookFormRegister(expression) ??
    readDataSpread(context.checker, expression);
  const adapters = createSurfaceAdapters(context, index);
  const isImageFallback = createImageFallbackReader(context, index);
  const contexts = createReactContextValues(context, index);
  const readConditionalArkAlias = createConditionalArkAliasReader(
    context.checker,
    index,
  );
  const candidates = new Map<string, Candidate>();
  const arrayMap = createArrayMapReader(context, constants);
  const readArrayItem = (
    frame: Frame,
    input: ts.Expression,
  ): ts.Expression | undefined => {
    if (isNil(frame.arrayItem)) return undefined;
    const node = unwrapExpression(input);
    if (ts.isIdentifier(node)) {
      const symbol = index.valueSymbol(node);
      return isNil(symbol) ? undefined : frame.arrayItem.get(symbol);
    }
    if (ts.isPropertyAccessExpression(node) && !node.questionDotToken) {
      const supplied = readArrayItem(frame, node.expression);
      const object = isNil(supplied) ? undefined : unwrapExpression(supplied);
      if (!isNil(object) && ts.isObjectLiteralExpression(object))
        return staticObjectFields(object)?.get(node.name.text);
    }
    return undefined;
  };
  const readProp: SurfaceExtraction['readProp'] = (frame, expression) => {
    const supplied = props.readProp(frame, expression);
    if (!isNil(supplied)) return supplied;
    const item = readArrayItem(frame, expression);
    return isNil(item)
      ? undefined
      : {
          kind: 'bound',
          expression: item,
          frame,
          source: index.location(item),
        };
  };
  // ハンドルを引いて閉じる操作はRootの開閉として届く。目印以外を置くと操作の受け手が増えるので認めない。
  const holdsOnlyGrabberIndicators = (children: readonly ts.JsxChild[]) =>
    children.every((child) => {
      if (ts.isJsxText(child)) return /^[\t \r\n]*$/u.test(child.text);
      if (!ts.isJsxSelfClosingElement(child)) return false;
      const tag = adapters.tag(child);
      return (
        !isNil(tag) &&
        'drawerSlot' in tag &&
        tag.drawerSlot === 'Drawer.GrabberIndicator' &&
        child.attributes.properties.every(
          (property) =>
            ts.isJsxAttribute(property) &&
            jsxAttributeName(property.name) === 'className',
        )
      );
    });
  const component = (opening: Opening) => {
    if (ts.isJsxNamespacedName(opening.tagName)) return undefined;
    const forwarded = adapters.forwardRef(opening);
    if (!isNil(forwarded)) {
      const safe = props.canForward(forwarded.node, (child, name) => {
        const event = adapters
          .tag(child)
          ?.events.find((candidate) => candidate.name === name);
        if (isNil(event)) return 'unsupported';
        return event.supplementary ? 'supplementary' : 'primary';
      });
      return safe ? forwarded : undefined;
    }
    const target = index.resolveFunction(opening.tagName);
    return !isNil(target) && !ts.isConstructorDeclaration(target.node)
      ? target
      : undefined;
  };
  /**
   * Button の asChild は子へ属性を合成するだけで、loading のときだけ子のクリックを止める。
   * loading が無く、子が next/link の1要素だけなら、その Link をそのまま描画するとみなす。
   * 中身の分からない spread は、このあとの as の検査で止まる。
   */
  const isLinkSlot = (supply: SuppliedProps) => {
    if (supply.children.length !== 1) return false;
    const loading = suppliedValue(supply, 'loading');
    if (
      loading.kind !== 'absent' &&
      !(
        loading.kind === 'bound' &&
        loading.expression.kind === ts.SyntaxKind.FalseKeyword
      )
    )
      return false;
    const child = supply.children[0];
    if (isNil(child) || child.kind !== 'bound') return false;
    const element = unwrapExpression(child.expression);
    const opening = ts.isJsxElement(element)
      ? element.openingElement
      : ts.isJsxSelfClosingElement(element)
        ? element
        : undefined;
    return (
      !isNil(opening) &&
      adapters.tag(opening)?.id === 'package:next/link#default'
    );
  };
  const tagId = (opening: Opening) =>
    adapters.tag(opening)?.id ??
    component(opening)?.id ??
    `unknown:${opening.tagName.getText()}`;
  const {
    tagLocator,
    registerSite: recordSite,
    diagnose,
    finish,
  } = createSurfaceSites(index, tagId, (call) => {
    // 探索がmapのsiteに付けるtagとkeyの作り方。同じものどうしだけが同じIDになりうる。
    const map = arrayMap.read(call);
    if (!isNil(map)) return `array:${map.operation}:${map.receiver}`;
    const data = arrayMap.readData(call);
    return isNil(data) ? undefined : `@item[*]:${data.keyPaths.join(',')}`;
  });
  const registerSite: typeof recordSite = (
    scope,
    node,
    tag,
    details,
    position,
    keys = [],
    eventAttribute,
  ) => {
    const enclosingMaps =
      scope.frame.arraySites?.filter(
        ({ root }) =>
          node.getSourceFile() === root.getSourceFile() &&
          node.pos >= root.pos &&
          node.end <= root.end,
      ) ?? [];
    // 匿名renderの所有者はmoduleのまま、同じファイル内の部品をlocatorで区別する。
    const forwardRefId = props.forwardRefId(scope.frame);
    return recordSite(
      scope,
      node,
      tag,
      details,
      position,
      [
        ...(isNil(forwardRefId) ? [] : [forwardRefId]),
        ...enclosingMaps.map(({ location }) => location),
        ...keys,
      ],
      eventAttribute,
    );
  };

  const append = (
    visit: Visit,
    site: SurfaceSite,
    kind: 'render' | 'pass-prop',
  ): SurfaceFlowStep[] => [
    ...visit.flow,
    {
      kind,
      source: site.source,
      from: visit.flow.at(-1)?.to ?? { kind: 'node', nodeId: visit.entry.id },
      to: siteEndpoint(site),
    },
  ];
  const mount = (
    visit: Visit,
    site: SurfaceSite,
    kind: 'render' | 'pass-prop',
  ) => ({
    ...visit,
    frame: props.withMounts(visit.frame, [
      ...visit.frame.mountSiteIds,
      site.id,
    ]),
    flow: append(visit, site, kind),
  });

  const constValue = (expression: ts.Expression) => {
    if (!ts.isIdentifier(expression)) return undefined;
    const declaration =
      context.checker.getSymbolAtLocation(expression)?.valueDeclaration;
    if (
      isNil(declaration) ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) ||
      isNil(index.filePath(declaration))
    )
      return undefined;
    return declaration.initializer;
  };

  /**
   * 部品の中の `const { key } = prop` で取り出した値を、そのpropにその場で書いた
   * object literalから読む。キーが無ければ省略、あればその値。spreadや計算したキー、
   * 既定値・rest・入れ子の分割代入があるときは読まない。
   */
  const readDestructuredMember = (
    frame: Frame,
    input: ts.Expression,
  ): BoundValue | undefined => {
    if (!ts.isIdentifier(input)) return undefined;
    const element =
      context.checker.getSymbolAtLocation(input)?.valueDeclaration;
    if (
      isNil(element) ||
      !ts.isBindingElement(element) ||
      !isNil(element.initializer) ||
      !isNil(element.dotDotDotToken) ||
      !ts.isIdentifier(element.name) ||
      !ts.isObjectBindingPattern(element.parent)
    )
      return undefined;
    const declaration = element.parent.parent;
    const key = element.propertyName ?? element.name;
    if (
      !ts.isIdentifier(key) ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isVariableDeclarationList(declaration.parent) ||
      !(declaration.parent.flags & ts.NodeFlags.Const) ||
      isNil(declaration.initializer)
    )
      return undefined;
    const supplied = props.readProp(
      frame,
      unwrapExpression(declaration.initializer),
    );
    if (supplied?.kind !== 'bound') return undefined;
    const literal = unwrapExpression(supplied.expression);
    if (!ts.isObjectLiteralExpression(literal)) return undefined;
    let member: ts.Expression | undefined;
    for (const property of literal.properties) {
      if (
        !(
          ts.isPropertyAssignment(property) ||
          ts.isShorthandPropertyAssignment(property)
        ) ||
        !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
      )
        return undefined;
      if (property.name.text === key.text)
        member = ts.isPropertyAssignment(property)
          ? property.initializer
          : property.name;
    }
    return isNil(member)
      ? { kind: 'absent' }
      : {
          kind: 'bound',
          expression: member,
          frame: supplied.frame,
          source: index.location(member),
        };
  };
  const readValue = (frame: Frame, node: ts.Expression) =>
    props.readProp(frame, node) ?? readDestructuredMember(frame, node);

  /**
   * 値の供給元へ1歩進む。供給されたpropsかconstなら次の式（next）、
   * どちらでもなければ終端（end）、propsが省略・未知なら止まる（stop）。
   */
  const stepValue = (node: ts.Expression, frame: Frame) => {
    const value = readValue(frame, node);
    if (value?.kind === 'bound')
      return {
        kind: 'next',
        expression: value.expression,
        frame: value.frame,
      } as const;
    if (!isNil(value)) return { kind: 'stop', value } as const;
    const initializer = constValue(node);
    return isNil(initializer)
      ? ({ kind: 'end' } as const)
      : ({ kind: 'next', expression: initializer, frame } as const);
  };

  // 実際に渡るリテラルだけを読み、spreadや書き換えられたpropsは未知のまま扱う。
  // truthyでは、比較には使えないが真偽だけは決まる値（JSX・object・関数）を真として読む。
  const renderLiteral = (
    input: ts.Expression,
    frame: Frame,
    {
      isTag = false,
      truthy = false,
    }: { isTag?: boolean; truthy?: boolean } = {},
  ): boolean | number | string | undefined => {
    const seen = new Set<ts.Expression>();
    let expression: ts.Expression | undefined = input;
    let origin = frame;
    while (!isNil(expression)) {
      const input = unwrapExpression(expression);
      const node = readArrayItem(origin, input) ?? input;
      if (seen.has(node)) return undefined;
      seen.add(node);
      if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
      if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
      if (ts.isStringLiteralLike(node)) return node.text;
      if (ts.isNumericLiteral(node)) return Number(node.text);
      if (truthy && alwaysTruthy(node)) return true;
      // 動的な要素名も、このmountで分岐が確定した場合だけリテラルを読む。
      if (isTag && ts.isConditionalExpression(node)) {
        const condition = renderCondition(node.condition, origin);
        if (isNil(condition)) return undefined;
        expression = condition ? node.whenTrue : node.whenFalse;
        continue;
      }
      const step = stepValue(node, origin);
      if (step.kind === 'end') return undefined;
      // 値を書かないJSX属性はReactでは常にtrueになる。
      if (step.kind === 'stop')
        return step.value.kind === 'unknown' &&
          ts.isJsxAttribute(step.value.node) &&
          isNil(step.value.node.initializer)
          ? true
          : undefined;
      expression = step.expression;
      origin = step.frame;
    }
    return undefined;
  };

  const readLocalCondition: SurfaceExtraction['readLocalCondition'] = (
    frame,
    expression,
  ) => {
    const known = props.readLocalCondition(frame, expression);
    if (!isNil(known) || !frame.arrayItem || !ts.isBinaryExpression(expression))
      return known;
    const { left, operatorToken, right } = expression;
    const item = readArrayItem(frame, left);
    if (
      isNil(item) ||
      !(ts.isStringLiteralLike(right) || ts.isNumericLiteral(right)) ||
      !(
        operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken ||
        operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken
      )
    )
      return undefined;
    const matches = renderLiteral(item, frame) === renderLiteral(right, frame);
    return {
      value:
        matches ===
        (operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken),
      source: expression,
    };
  };

  const isRamdaIsNil = (callee: ts.Expression) => {
    if (!ts.isIdentifier(callee)) return false;
    const declaration =
      context.checker.getSymbolAtLocation(callee)?.declarations?.[0];
    if (isNil(declaration) || !ts.isImportSpecifier(declaration)) return false;
    const module = declaration.parent.parent.parent.moduleSpecifier;
    return (
      ts.isStringLiteral(module) &&
      module.text === 'ramda' &&
      (declaration.propertyName ?? declaration.name).text === 'isNil'
    );
  };

  /** 型が null・undefined を含まなければ false、それだけなら true。any・unknown は未知。 */
  const typeIsNil = (expression: ts.Expression) => {
    const value = unwrapExpression(expression);
    if (value.kind === ts.SyntaxKind.NullKeyword) return true;
    // JSX属性の文字列リテラルの型はanyになるので、構文で決まる値は型を見ずに判定する。
    if (
      ts.isStringLiteralLike(value) ||
      ts.isNumericLiteral(value) ||
      ts.isTemplateExpression(value) ||
      value.kind === ts.SyntaxKind.TrueKeyword ||
      value.kind === ts.SyntaxKind.FalseKeyword ||
      alwaysTruthy(value)
    )
      return false;
    const type = context.checker.getTypeAtLocation(value);
    const parts = type.isUnion() ? type.types : [type];
    const nilFlags =
      ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void;
    if (
      parts.some(
        (part) =>
          (part.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0,
      )
    )
      return undefined;
    if (parts.every((part) => (part.flags & nilFlags) === 0)) return false;
    if (parts.every((part) => (part.flags & nilFlags) !== 0)) return true;
    return undefined;
  };

  /** ramdaのisNil(x)を、供給されたpropsまたは型から評価する。 */
  const renderIsNil = (input: ts.Expression, frame: Frame) => {
    const value = readValue(frame, unwrapExpression(input));
    if (isNil(value)) return typeIsNil(input);
    if (value.kind === 'absent') return true;
    return value.kind === 'bound' ? typeIsNil(value.expression) : undefined;
  };

  /** 供給されたpropsと部品の中のconstをたどり、最後に届いた式とそのframeを返す。 */
  const followValue = (input: ts.Expression, frame: Frame) => {
    const seen = new Set<ts.Expression>();
    let expression = unwrapExpression(input);
    let origin = frame;
    while (!seen.has(expression)) {
      seen.add(expression);
      const node = readArrayItem(origin, expression) ?? expression;
      const step = stepValue(node, origin);
      if (step.kind === 'stop') return undefined;
      if (step.kind === 'end') return node;
      expression = unwrapExpression(step.expression);
      origin = step.frame;
    }
    return undefined;
  };

  /**
   * declare・.d.ts の宣言だけで実体の無い値か。プロパティ・要素の参照、呼び出し、
   * await、非nullの断定をたどった根の識別子で判定する。根がリテラルや式なら実体がある。
   */
  const declaredOnly = (value: ts.Expression) => {
    let target = unwrapExpression(value);
    while (
      ts.isPropertyAccessExpression(target) ||
      ts.isElementAccessExpression(target) ||
      ts.isCallExpression(target) ||
      ts.isAwaitExpression(target) ||
      ts.isNonNullExpression(target)
    )
      target = unwrapExpression(target.expression);
    if (!ts.isIdentifier(target)) return false;
    const symbol = context.checker.getSymbolAtLocation(target);
    const declarations =
      (!isNil(symbol) && symbol.flags & ts.SymbolFlags.Alias
        ? context.checker.getAliasedSymbol(symbol)
        : symbol
      )?.declarations ?? [];
    return (
      declarations.length === 0 ||
      declarations.some(
        (declaration) =>
          declaration.getSourceFile().isDeclarationFile ||
          (ts.getCombinedModifierFlags(declaration) &
            ts.ModifierFlags.Ambient) !==
            0,
      )
    );
  };

  /**
   * 値の型がリテラル型（文字列・数値・真偽・null・undefined）だけの union なら、
   * literal との一致を型から決める。全部が一致なら true、どれも一致しなければ false。
   * 実体の無い宣言の型は信じない。
   */
  const literalTypeEquals = (
    input: ts.Expression,
    frame: Frame,
    literal: boolean | number | string,
  ) => {
    const value = followValue(input, frame);
    if (isNil(value) || declaredOnly(value)) return undefined;
    const type = context.checker.getTypeAtLocation(value);
    const parts = type.isUnion() ? type.types : [type];
    const matches = parts.map((part) => {
      if (part.isStringLiteral() || part.isNumberLiteral())
        return part.value === literal;
      if (part.flags & ts.TypeFlags.BooleanLiteral)
        return (context.checker.typeToString(part) === 'true') === literal;
      if (part.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined))
        return false;
      return undefined;
    });
    if (matches.some(isNil)) return undefined;
    if (matches.every(Boolean)) return true;
    return matches.some(Boolean) ? undefined : false;
  };

  /**
   * データのmapの要素から読むイベント（`items.map((item) => ... item.onPick)`）で、
   * 渡した配列の要素の型がどれもそのキーを持たないとき true を返す。
   * 型にキーがあれば（省略可能でも）渡りうるので false。
   */
  const mapItemMemberAbsent = (input: ts.Expression, frame: Frame) => {
    const access = unwrapExpression(input);
    if (
      !ts.isPropertyAccessExpression(access) ||
      !ts.isIdentifier(access.expression)
    )
      return false;
    const parameter = context.checker.getSymbolAtLocation(
      access.expression,
    )?.valueDeclaration;
    const render = parameter?.parent;
    const call = render?.parent;
    if (
      isNil(parameter) ||
      !ts.isParameter(parameter) ||
      isNil(render) ||
      !(ts.isArrowFunction(render) || ts.isFunctionExpression(render)) ||
      render.parameters[0] !== parameter ||
      isNil(call) ||
      !ts.isCallExpression(call) ||
      call.arguments[0] !== render ||
      !ts.isPropertyAccessExpression(call.expression) ||
      call.expression.name.text !== 'map' ||
      isNil(arrayMap.readData(call))
    )
      return false;
    const array = followValue(call.expression.expression, frame);
    if (isNil(array)) return false;
    const arrays = context.checker.getTypeAtLocation(array);
    const elements = (arrays.isUnion() ? arrays.types : [arrays]).map((part) =>
      context.checker.getIndexTypeOfType(part, ts.IndexKind.Number),
    );
    return elements.every(
      (element) =>
        !isNil(element) &&
        (element.isUnion() ? element.types : [element]).every(
          // index signatureや空のobject型は、どのキーも渡りうる。
          (part) =>
            (part.flags & ts.TypeFlags.Object) !== 0 &&
            part.getProperties().length > 0 &&
            context.checker.getIndexInfosOfType(part).length === 0 &&
            isNil(context.checker.getPropertyOfType(part, access.name.text)),
        ),
    );
  };

  const renderCondition = (
    input: ts.Expression,
    frame: Frame,
    seen: ReadonlySet<ts.Expression> = new Set(),
  ): boolean | undefined => {
    const condition = unwrapExpression(input);
    if (seen.has(condition)) return undefined;
    const visited = new Set(seen).add(condition);
    const local = readLocalCondition(frame, condition);
    if (!isNil(local)) return local.value;
    if (
      props.isForwardRef(frame) &&
      props.readProp(frame, condition)?.kind === 'absent'
    )
      return false;
    if (
      ts.isPrefixUnaryExpression(condition) &&
      condition.operator === ts.SyntaxKind.ExclamationToken
    ) {
      const operand = renderCondition(condition.operand, frame, visited);
      return isNil(operand) ? undefined : !operand;
    }
    const [argument] = ts.isCallExpression(condition)
      ? condition.arguments
      : [];
    if (
      ts.isCallExpression(condition) &&
      !condition.questionDotToken &&
      condition.arguments.length === 1 &&
      !isNil(argument) &&
      !ts.isSpreadElement(argument) &&
      isRamdaIsNil(unwrapExpression(condition.expression))
    )
      return renderIsNil(argument, frame);
    // 部品の中のconstは、同じframeで初期値の条件を読む。
    if (ts.isIdentifier(condition) && isNil(props.readProp(frame, condition))) {
      const initializer = constValue(condition);
      if (!isNil(initializer))
        return renderCondition(initializer, frame, visited);
    }
    if (ts.isBinaryExpression(condition)) {
      const operator = condition.operatorToken.kind;
      if (operator === ts.SyntaxKind.AmpersandAmpersandToken) {
        const left = renderCondition(condition.left, frame, visited);
        if (left === false) return false;
        const right = renderCondition(condition.right, frame, visited);
        // 右が偽なら、左が何であっても偽になる。
        if (right === false) return false;
        return left === true ? right : undefined;
      }
      if (operator === ts.SyntaxKind.GreaterThanToken) {
        const left = renderLiteral(condition.left, frame);
        const right = renderLiteral(condition.right, frame);
        if (typeof left === 'number' && typeof right === 'number')
          return left > right;
      }
      if (
        operator === ts.SyntaxKind.EqualsEqualsEqualsToken ||
        operator === ts.SyntaxKind.ExclamationEqualsEqualsToken
      ) {
        const left = renderLiteral(condition.left, frame);
        const right = renderLiteral(condition.right, frame);
        const equal =
          !isNil(left) && !isNil(right)
            ? left === right
            : !isNil(left)
              ? literalTypeEquals(condition.right, frame, left)
              : !isNil(right)
                ? literalTypeEquals(condition.left, frame, right)
                : undefined;
        if (!isNil(equal))
          return operator === ts.SyntaxKind.EqualsEqualsEqualsToken
            ? equal
            : !equal;
      }
    }
    const literal = renderLiteral(condition, frame, { truthy: true });
    return isNil(literal) ? undefined : Boolean(literal);
  };

  const renderable = new WeakMap<ts.Expression, boolean>();
  const mayRender = (expression: ts.Expression) => {
    const cached = renderable.get(expression);
    if (!isNil(cached)) return cached;
    const type = context.checker.getTypeAtLocation(expression);
    const seen = new Set<ts.Type>();
    const includesElement = (part: ts.Type): boolean => {
      if (seen.has(part)) return false;
      seen.add(part);
      if (part.isUnionOrIntersection()) return part.types.some(includesElement);
      if (
        context.checker.isArrayType(part) ||
        context.checker.isTupleType(part)
      ) {
        const element = context.checker.getIndexTypeOfType(
          part,
          ts.IndexKind.Number,
        );
        return !isNil(element) && includesElement(element);
      }
      const awaited = context.checker.getAwaitedType(part);
      if (!isNil(awaited) && awaited !== part) return includesElement(awaited);
      return (
        (part.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0 ||
        ['ReactNode', 'ReactElement', 'ReactPortal', 'Element'].includes(
          part.aliasSymbol?.name ?? part.getSymbol()?.name ?? '',
        ) ||
        (!isNil(part.getProperty('props')) &&
          !isNil(part.getProperty('type')) &&
          !isNil(part.getProperty('key')))
      );
    };
    const result = includesElement(type);
    renderable.set(expression, result);
    return result;
  };

  // 未知の供給値は、描画siteを持ち得ないと型から証明できる場合だけ終端にする。
  const isPassiveValueType = (type: ts.Type): boolean => {
    if ((type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0)
      return false;
    if (type.isUnion()) return type.types.every(isPassiveValueType);
    return (
      (type.flags &
        (ts.TypeFlags.StringLike |
          ts.TypeFlags.NumberLike |
          ts.TypeFlags.BooleanLike |
          ts.TypeFlags.BigIntLike |
          ts.TypeFlags.ESSymbolLike |
          ts.TypeFlags.Null |
          ts.TypeFlags.Undefined |
          ts.TypeFlags.Never)) !==
        0 || type.getCallSignatures().length > 0
    );
  };

  let visits = 0;
  let isTruncated = false;
  const inspect = (
    input: ts.Expression,
    state: Visit,
    active: ReadonlySet<ts.Expression>,
  ) => {
    if (isTruncated) return;
    const node = unwrapExpression(input);
    // 循環は active、部品の入れ子の暴走は ancestors の段数が止めるので、経路の長さでは止めない。
    if (++visits > MAX_RENDER_VISITS) {
      isTruncated = true;
      diagnose(
        state,
        node,
        'SURFACE_RENDER_LIMIT',
        '描画候補の探索上限に達しました。',
      );
      return;
    }
    if (active.has(node)) {
      diagnose(
        state,
        node,
        'SURFACE_RENDER_CYCLE',
        '描画値の参照が循環しています。',
      );
      return;
    }
    const seen = new Set([...active, node]);
    if (emptyRender(node) || !isNil(readArrayItem(state.frame, node))) return;
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      inspectElement(node, state, seen);
      return;
    }
    if (ts.isJsxFragment(node)) {
      inspectChildren(node.children, state, seen);
      return;
    }
    if (ts.isConditionalExpression(node)) {
      const condition = renderCondition(node.condition, state.frame);
      if (condition !== false) inspect(node.whenTrue, state, seen);
      if (condition !== true) inspect(node.whenFalse, state, seen);
      return;
    }
    if (
      ts.isBinaryExpression(node) &&
      logicalRenderOperators.has(node.operatorToken.kind)
    ) {
      if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
        if (renderCondition(node.left, state.frame) !== false)
          inspect(node.right, state, seen);
      } else {
        inspect(node.left, state, seen);
        inspect(node.right, state, seen);
      }
      return;
    }
    if (ts.isArrayLiteralExpression(node)) {
      for (const element of node.elements)
        inspect(
          ts.isSpreadElement(element) ? element.expression : element,
          state,
          seen,
        );
      return;
    }
    if (ts.isCallExpression(node)) {
      const child = adapters.portalChild(node);
      if (!isNil(child)) {
        inspect(child, state, seen);
        return;
      }
    }
    if (ts.isCallExpression(node)) {
      const length = arrayMap.passiveFromLength(node);
      if (!isNil(length)) {
        const count = renderLiteral(length, state.frame);
        if (
          typeof count === 'number' &&
          Number.isSafeInteger(count) &&
          count >= 0
        )
          return;
      }
      const map = arrayMap.read(node);
      if (!isNil(map)) {
        for (const { key, bindings } of map.items) {
          const site = registerSite(
            state,
            node,
            `array:${map.operation}:${map.receiver}`,
            { kind: 'mount' },
            node,
            [`key=${key}`],
          );
          const child = mount(state, site, 'render');
          child.frame.arraySites = [
            ...(child.frame.arraySites ?? []),
            {
              location: `array:${JSON.stringify([
                map.operation === 'map'
                  ? map.receiver
                  : `values:${map.receiver}`,
                // 要素ごとのkeyだけを除く（同じmapの要素は同じ位置。末尾の区別は残す）。
                ...withoutLast(site.locator, `key=${key}`),
              ])}`,
              root: map.body,
            },
          ];
          child.frame.arrayItem = new Map([
            ...(child.frame.arrayItem ?? []),
            ...bindings,
          ]);
          inspect(map.body, child, seen);
        }
        return;
      }
      const dataMap = arrayMap.readData(node);
      if (!isNil(dataMap)) {
        const site = registerSite(
          state,
          node,
          'array:map:@item[*]',
          { kind: 'mount' },
          node,
          dataMap.keyPaths.map((path) => `key=${path}`),
        );
        const child = mount(state, site, 'render');
        child.frame.arraySites = [
          ...(child.frame.arraySites ?? []),
          {
            location: `array:${JSON.stringify(['@item[*]', ...site.locator])}`,
            root: dataMap.body,
          },
        ];
        // 実行時の要素は供給値が不明なのでarrayItemへ追加しない。
        for (const expression of functionReturns(dataMap.body, (condition) =>
          renderCondition(condition, child.frame),
        ))
          inspect(expression, child, seen);
        return;
      }
    }
    const childValues = props.readChildren(state.frame, node);
    const value = props.readProp(state.frame, node);
    // 数値・文字列などは描画siteを持たないので、供給元を辿らない（深さの上限を使い切らない）。
    if (
      isNil(childValues) &&
      value?.kind === 'bound' &&
      isPassiveValueType(context.checker.getTypeAtLocation(node))
    )
      return;
    if (!isNil(childValues) || value?.kind === 'bound') {
      const name = props.propName(state.frame, node) ?? 'unknown';
      const site = registerSite(state, node, `slot:${name}`, { kind: 'mount' });
      const child = mount(state, site, 'pass-prop');
      for (const bound of childValues ??
        (value?.kind === 'bound' ? [value] : []))
        inspectBound(bound, child, seen);
      return;
    }
    // 文字だけのchildrenは値が未確定でも描画siteを持たない。
    if (
      value?.kind === 'absent' ||
      (value?.kind === 'unknown' &&
        (ts.isJsxText(value.node) ||
          (!isNil(value.valueType) && isPassiveValueType(value.valueType))))
    )
      return;
    const initialized = constValue(node);
    if (!isNil(initialized)) {
      if (mayRender(initialized)) {
        const site = registerSite(state, node, `value:${node.getText()}`, {
          kind: 'mount',
        });
        inspect(initialized, mount(state, site, 'render'), seen);
      } else inspect(initialized, state, seen);
      return;
    }
    if (value?.kind === 'unknown' || mayRender(input))
      diagnose(
        state,
        value?.kind === 'unknown' && ts.isJsxSpreadAttribute(value.node)
          ? value.node
          : node,
        'SURFACE_UNRESOLVED_RENDER_VALUE',
        '描画値を静的に解決できません。',
      );
  };

  const inspectBound = (
    value: BoundExpression,
    state: Visit,
    active: ReadonlySet<ts.Expression>,
  ) => {
    const frame = props.withMounts(value.frame, state.frame.mountSiteIds);
    if (isNil(state.frame.contextValues)) delete frame.contextValues;
    else frame.contextValues = state.frame.contextValues;
    inspect(value.expression, { ...state, frame }, active);
  };

  const inspectChildren = (
    children: readonly ts.JsxChild[],
    state: Visit,
    active: ReadonlySet<ts.Expression>,
  ) => {
    for (const child of children) {
      if (ts.isJsxText(child)) continue;
      const expression = ts.isJsxExpression(child) ? child.expression : child;
      if (!isNil(expression)) inspect(expression, state, active);
    }
  };

  const inspectElement = (
    node: ts.JsxElement | ts.JsxSelfClosingElement,
    parentState: Visit,
    active: ReadonlySet<ts.Expression>,
  ) => {
    const opening = ts.isJsxElement(node) ? node.openingElement : node;
    const children = ts.isJsxElement(node) ? node.children : [];
    const itemTag = ts.isIdentifier(opening.tagName)
      ? readArrayItem(parentState.frame, opening.tagName)
      : undefined;
    // 固定配列で供給されたアイコンにも既存の装飾用部品の検証を適用する。
    const fixedTag =
      !isNil(itemTag) &&
      ts.isIdentifier(itemTag) &&
      ts.isJsxSelfClosingElement(opening)
        ? adapters.tag(
            ts.factory.updateJsxSelfClosingElement(
              opening,
              itemTag,
              opening.typeArguments,
              opening.attributes,
            ),
          )
        : undefined;
    const knownTag =
      adapters.tag(opening) ??
      (fixedTag?.id.startsWith('package:@phosphor-icons/react/ssr#')
        ? fixedTag
        : undefined);
    const provider = contexts.provider(opening);
    const alias = isNil(knownTag)
      ? readConditionalArkAlias(opening)
      : undefined;
    const branch = !isNil(alias)
      ? renderLiteral(alias.condition, parentState.frame)
      : undefined;
    const aliasTag =
      !isNil(alias) && typeof branch === 'boolean'
        ? adapters.conditionalArkTag(branch ? alias.whenTrue : alias.whenFalse)
        : undefined;
    let state =
      !isNil(aliasTag) && !('drawerSlot' in aliasTag)
        ? mount(
            parentState,
            registerSite(parentState, opening, aliasTag.id, { kind: 'mount' }),
            'render',
          )
        : parentState;
    if (!isNil(provider)) {
      const frame = props.withMounts(state.frame, state.frame.mountSiteIds);
      frame.contextValues = new Map([
        ...(frame.contextValues ?? []),
        [
          provider.context.declaration,
          { value: provider.value, frame: state.frame },
        ],
      ]);
      state = { ...state, frame };
    }
    const declaredTag = knownTag ?? aliasTag;
    const name =
      isNil(declaredTag) && ts.isIdentifier(opening.tagName)
        ? renderLiteral(opening.tagName, state.frame, { isTag: true })
        : undefined;
    const tag =
      declaredTag ??
      (typeof name === 'string' && /^[a-z][a-zA-Z0-9-]*$/u.test(name)
        ? adapters.intrinsicTag(name)
        : undefined);
    const target = isNil(tag) ? component(opening) : undefined;
    const supply = suppliedProps(
      opening,
      children,
      state.frame,
      index,
      readSpread,
    );
    if (!isNil(tag)) {
      if ('drawerSlot' in tag) {
        const isRoot = tag.drawerSlot === 'Drawer.Root';
        const isDescription = tag.drawerSlot === 'Drawer.Description';
        // 開閉ボタンは押すとRootの開閉を呼ぶだけで、asChildなら唯一の子をそのまま描画する。
        const isTrigger =
          tag.drawerSlot === 'Drawer.Trigger' ||
          tag.drawerSlot === 'Drawer.CloseTrigger';
        const asChild = suppliedValue(supply, 'asChild');
        const forwardsToChild =
          asChild.kind === 'absent' ||
          (asChild.kind === 'unknown' &&
            ts.isJsxAttribute(asChild.node) &&
            isNil(asChild.node.initializer)) ||
          (asChild.kind === 'bound' &&
            asChild.expression.kind === ts.SyntaxKind.TrueKeyword);
        if (
          (!isRoot && !state.inDrawer) ||
          !isNil(supply.unknownSource) ||
          ['as', 'dangerouslySetInnerHTML'].some(
            (name) => suppliedValue(supply, name).kind !== 'absent',
          ) ||
          (isDescription
            ? !isPassiveDrawerDescription(opening, children)
            : isTrigger
              ? !forwardsToChild
              : asChild.kind !== 'absent') ||
          (tag.drawerSlot === 'Drawer.Grabber' &&
            !holdsOnlyGrabberIndicators(children))
        ) {
          diagnose(
            state,
            node,
            'SURFACE_UNRESOLVED_COMPONENT',
            'Drawerの描画先または転送属性を確定できません。',
          );
          return;
        }
        if (
          isRoot ||
          isDescription ||
          tag.drawerSlot === 'Drawer.Content' ||
          !isNil(aliasTag)
        ) {
          state = mount(
            { ...state, inDrawer: true },
            registerSite(state, opening, tag.id, { kind: 'mount' }),
            'render',
          );
        }
      }
      if (
        tag.id.startsWith('package:@ark-ui/react/switch#Switch.') &&
        (!isNil(supply.unknownSource) ||
          suppliedValue(supply, 'asChild').kind !== 'absent' ||
          suppliedValue(supply, 'as').kind !== 'absent' ||
          suppliedValue(supply, 'dangerouslySetInnerHTML').kind !== 'absent')
      ) {
        diagnose(
          state,
          node,
          'SURFACE_UNRESOLVED_COMPONENT',
          'Switchの描画先または転送属性を確定できません。',
        );
        return;
      }
      if ('isFormController' in tag) {
        // ControllerはuseControllerの値で、渡されたrenderを同期的に呼び出す。
        const render = suppliedValue(supply, 'render');
        const name = suppliedValue(supply, 'name');
        const renderer =
          render.kind === 'bound' ? render.expression : undefined;
        const field =
          !isNil(renderer) && ts.isArrowFunction(renderer)
            ? renderer.parameters[0]?.name
            : undefined;
        if (
          isNil(supply.unknownSource) &&
          !supply.hasChildren &&
          suppliedValue(supply, 'children').kind === 'absent' &&
          suppliedValue(supply, 'as').kind === 'absent' &&
          suppliedValue(supply, 'asChild').kind === 'absent' &&
          suppliedValue(supply, 'ref').kind === 'absent' &&
          ![...supply.attributes.keys()].some((name) =>
            /^on[A-Z]/u.test(name),
          ) &&
          name.kind === 'bound' &&
          ts.isStringLiteral(name.expression) &&
          render.kind === 'bound' &&
          ts.isJsxExpression(render.expression.parent) &&
          ts.isJsxAttribute(render.expression.parent.parent) &&
          render.expression.parent.parent.parent === opening.attributes &&
          !isNil(renderer) &&
          ts.isArrowFunction(renderer) &&
          !renderer.modifiers?.length &&
          renderer.parameters.length === 1 &&
          isNil(renderer.parameters[0]?.initializer) &&
          isNil(renderer.parameters[0]?.dotDotDotToken) &&
          !isNil(field) &&
          ts.isObjectBindingPattern(field) &&
          field.elements.length === 1 &&
          field.elements.some(
            (element) =>
              ts.isIdentifier(element.name) &&
              (element.propertyName ?? element.name).getText() === 'field' &&
              isNil(element.dotDotDotToken) &&
              isNil(element.initializer),
          ) &&
          !ts.isBlock(renderer.body)
        ) {
          const body = unwrapExpression(renderer.body);
          if (ts.isJsxElement(body) || ts.isJsxSelfClosingElement(body)) {
            const slot = registerSite(
              state,
              opening,
              tag.id,
              { kind: 'mount' },
              opening,
              [...tagLocator(opening).slice(1), 'slot:render'],
            );
            const child = mount(state, slot, 'pass-prop');
            inspect(body, child, active);
            return;
          }
        }
        diagnose(
          state,
          node,
          'SURFACE_UNRESOLVED_COMPONENT',
          'Controllerの描画コールバックを確定できません。',
        );
        return;
      }
      const asChild = suppliedValue(supply, 'asChild');
      if (
        'isButton' in tag &&
        asChild.kind !== 'absent' &&
        !(
          asChild.kind === 'bound' &&
          asChild.expression.kind === ts.SyntaxKind.FalseKeyword
        ) &&
        !isLinkSlot(supply)
      ) {
        diagnose(
          state,
          node,
          'SURFACE_UNRESOLVED_BUTTON_SLOT',
          'ButtonのasChild転送は確定できません。',
        );
        return;
      }
      if ('isButton' in tag && suppliedValue(supply, 'as').kind !== 'absent') {
        diagnose(
          state,
          node,
          'SURFACE_UNRESOLVED_BUTTON_SLOT',
          'Buttonのasで描画する要素への転送は確定できません。',
        );
        return;
      }
      if (
        'isStyledLinkButton' in tag &&
        (!isNil(supply.unknownSource) ||
          suppliedValue(supply, 'href').kind === 'absent' ||
          [
            'as',
            'asChild',
            'legacyBehavior',
            'ref',
            'dangerouslySetInnerHTML',
          ].some((name) => suppliedValue(supply, name).kind !== 'absent'))
      ) {
        diagnose(
          state,
          node,
          'SURFACE_UNRESOLVED_COMPONENT',
          'LinkButtonの描画先または転送属性を確定できません。',
        );
        return;
      }
      const handled = new Set(tag.events.map(({ name }) => name));
      const reported = new Set<ts.Node>();
      const diagnoseUnsupported = (
        name: string | undefined,
        source: ts.Node,
      ) => {
        if (
          !isNil(name) &&
          ('isPassiveNext' in tag ? /^on/u : /^on[A-Z]/u).test(name) &&
          !handled.has(name) &&
          !reported.has(source) &&
          !(
            tag.id === 'package:next/image#default' &&
            name === 'onError' &&
            isImageFallback(source)
          )
        ) {
          reported.add(source);
          diagnose(
            state,
            source,
            'SURFACE_UNSUPPORTED_EVENT',
            'このJSXイベントの伝達は確定できません。',
          );
        }
      };
      for (const attribute of opening.attributes.properties) {
        if (ts.isJsxAttribute(attribute))
          diagnoseUnsupported(jsxAttributeName(attribute.name), attribute);
      }
      for (const [name, value] of supply.attributes) {
        if (value.kind === 'absent' || value.kind === 'runtime-local') continue;
        const source =
          value.kind === 'unknown'
            ? value.node
            : (value.sourceNode ?? value.expression.parent);
        diagnoseUnsupported(
          name,
          ts.isJsxExpression(source) ? source.parent : source,
        );
      }
      if ('isPassiveNext' in tag && !isNil(supply.unknownSource))
        diagnose(
          state,
          supply.unknownSource,
          'SURFACE_UNRESOLVED_COMPONENT',
          '描画部品に渡されるイベント属性を確定できません。',
        );
      if ('isSuspense' in tag) {
        // 一方だけが表示される境界なので、通常描画とfallbackを別のmountにする。
        const slot = (name: 'children' | 'fallback') =>
          mount(
            state,
            registerSite(state, opening, tag.id, { kind: 'mount' }, opening, [
              ...tagLocator(opening).slice(1),
              `slot:${name}`,
            ]),
            'pass-prop',
          );
        for (const name of ['children', 'fallback'] as const) {
          if (name === 'children' && supply.hasChildren) {
            inspectChildren(children, slot(name), active);
            continue;
          }
          const value = suppliedValue(supply, name);
          if (value.kind === 'bound') inspectBound(value, slot(name), active);
          else if (value.kind === 'unknown')
            diagnose(
              slot(name),
              value.node,
              'SURFACE_UNRESOLVED_CHILDREN',
              'Suspenseの描画内容を確定できません。',
            );
        }
        return;
      }
      const loading = suppliedValue(supply, 'loading');
      const loadingLiteral =
        loading.kind === 'bound'
          ? renderLiteral(loading.expression, loading.frame)
          : undefined;
      const isLoading =
        Boolean(loadingLiteral) ||
        (loading.kind === 'unknown' &&
          ts.isJsxAttribute(loading.node) &&
          isNil(loading.node.initializer));
      for (const event of tag.events) {
        if ('isStyledLinkButton' in tag && reported.size > 0) continue;
        if (
          event.name === 'onClick' &&
          'suppressesClickWhileLoading' in tag &&
          tag.suppressesClickWhileLoading &&
          isLoading
        )
          continue;
        const value = suppliedValue(supply, event.name);
        if (value.kind === 'absent') continue;
        if (
          value.kind === 'bound' &&
          mapItemMemberAbsent(value.expression, value.frame)
        )
          continue;
        // 補助のイベントは、書かれておらず中身の分からない spread からしか
        // 来えないとき、操作にしない（未対応だったころも何も作っていない）。
        if (
          event.supplementary &&
          value.kind === 'unknown' &&
          !opening.attributes.properties.some(
            (property) =>
              ts.isJsxAttribute(property) &&
              jsxAttributeName(property.name) === event.name,
          )
        )
          continue;
        // Dialog・Drawerへ転送していても、供給されない終了コールバックはイベントを登録しない。
        if (
          event === exitCompleteEvent &&
          isNil(supply.unknownSource) &&
          value.kind === 'bound' &&
          props.readProp(value.frame, value.expression)?.kind === 'absent'
        )
          continue;
        const attribute = opening.attributes.properties.findLast(
          (item) =>
            ts.isJsxAttribute(item) &&
            jsxAttributeName(item.name) === event.name,
        );
        const site = registerSite(
          state,
          opening,
          tag.id,
          { kind: 'interaction', event: event.event },
          attribute ?? opening,
          tagLocator(opening).slice(1),
          event.name,
        );
        const candidate = {
          entry: state.entry,
          frame: state.frame,
          site,
          value,
          renderFlow: append(state, site, 'render'),
        };
        candidates.set(
          JSON.stringify([state.entry, state.frame.mountSiteIds, site.id]),
          candidate,
        );
      }
      const declaredChildren = supply.hasChildren
        ? undefined
        : suppliedValue(supply, 'children');
      const isLoadingDisabled = !isLoading;
      const rendersChildren =
        tag.rendersChildren || ('isButton' in tag && isLoadingDisabled);
      if (rendersChildren) {
        inspectChildren(children, state, active);
        if (declaredChildren?.kind === 'bound')
          inspectBound(declaredChildren, state, active);
      }
      if (
        declaredChildren?.kind === 'unknown' ||
        (!rendersChildren &&
          (supply.children.some(({ expression }) => mayRender(expression)) ||
            (declaredChildren?.kind === 'bound' &&
              mayRender(declaredChildren.expression))))
      )
        diagnose(
          state,
          node,
          'SURFACE_UNRESOLVED_CHILDREN',
          '子要素の描画を確定できません。',
        );
      return;
    }
    if (isNil(target)) {
      diagnose(
        state,
        node,
        'SURFACE_UNRESOLVED_COMPONENT',
        'JSXのコンポーネント実体を確定できません。',
      );
      return;
    }
    const ancestor = `${opening.getSourceFile().fileName}:${opening.getStart()} ${state.frame.mountSiteIds.at(-1) ?? ''}`;
    if (
      state.ancestors.has(ancestor) ||
      state.ancestors.size >= MAX_RENDER_DEPTH
    ) {
      diagnose(
        state,
        node,
        'SURFACE_COMPONENT_RECURSION',
        'コンポーネント描画の循環または探索上限を検出しました。',
      );
      return;
    }
    const site = registerSite(
      state,
      opening,
      target.id,
      { kind: 'mount' },
      opening,
      tagLocator(opening).slice(1),
    );
    const next = mount(state, site, 'render');
    visitComponent(
      target.node,
      { ...next, ancestors: new Set([...state.ancestors, ancestor]) },
      supply,
      // 式の循環は frame の中だけを見る。部品をまたぐ循環は ancestors が止める。
      new Set(),
      'isForwardRef' in target ? target.id : undefined,
    );
  };

  const visitComponent = (
    node: FunctionNode,
    visit: Visit,
    supply: SuppliedProps,
    active: ReadonlySet<ts.Expression>,
    forwardRefId?: string,
  ) => {
    const ownerId = index.getFunction(node)?.id ?? index.moduleId(node);
    if (isNil(ownerId))
      throw new Error('描画コンポーネントの所有sourceが不明です。');
    const frame = { ...visit.frame, ownerId };
    props.register(frame, node, supply, forwardRefId);
    // このmountで固定配列の行が渡された分割代入だけを展開する。
    const pattern = node.parameters[0]?.name;
    if (!isNil(pattern) && ts.isObjectBindingPattern(pattern)) {
      const bindings = new Map(frame.arrayItem);
      for (const property of pattern.elements) {
        const key = property.propertyName;
        if (
          isNil(key) ||
          !ts.isIdentifier(key) ||
          !ts.isObjectBindingPattern(property.name) ||
          !isNil(property.initializer) ||
          !isNil(property.dotDotDotToken)
        )
          continue;
        const value = suppliedValue(supply, key.text);
        if (value.kind !== 'bound') continue;
        const row = readArrayItem(value.frame, value.expression);
        if (isNil(row) || !ts.isObjectLiteralExpression(row)) continue;
        const fields = staticObjectFields(row);
        if (isNil(fields)) continue;
        const members = new Map<ts.Symbol, ts.Expression>();
        for (const member of property.name.elements) {
          const name = member.propertyName ?? member.name;
          if (
            !ts.isIdentifier(name) ||
            !ts.isIdentifier(member.name) ||
            !isNil(member.initializer) ||
            !isNil(member.dotDotDotToken)
          )
            break;
          const symbol = index.valueSymbol(member.name);
          const expression = fields.get(name.text);
          if (isNil(symbol) || isNil(expression)) break;
          members.set(symbol, expression);
        }
        if (
          members.size === property.name.elements.length &&
          !changesBinding(context.checker, node.body, new Set(members.keys()))
        )
          for (const [symbol, expression] of members)
            bindings.set(symbol, expression);
      }
      if (bindings.size > 0) frame.arrayItem = bindings;
    }
    for (const expression of functionReturns(node.body, (condition) =>
      renderCondition(condition, frame),
    ))
      inspect(expression, { ...visit, frame }, active);
  };

  for (const { entry, node } of roots) {
    visits = 0;
    isTruncated = false;
    const frame = { ownerId: entry.id, mountSiteIds: [] };
    visitComponent(
      node,
      { entry, frame, flow: [], ancestors: new Set([entry.id]) },
      rootSuppliedProps(entry, node),
      new Set(),
    );
  }

  const renderedCandidates = [...candidates.values()];
  const interactionSites = new Set(
    renderedCandidates.flatMap(({ site, frame }) => [
      site.id,
      ...frame.mountSiteIds,
    ]),
  );
  const { sites, diagnostics, ambiguous } = finish(interactionSites);
  return {
    sites,
    candidates: renderedCandidates.filter(
      ({ site, frame }) =>
        !ambiguous.has(site.id) &&
        !frame.mountSiteIds.some((id) => ambiguous.has(id)),
    ),
    diagnostics,
    readProp,
    readLocalCondition,
  };
};
