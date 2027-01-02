import { isNil } from 'ramda';
import ts from 'typescript';

import { inlineFunction } from './callbackTruth';
import {
  collectProgramValueReferences,
  isProgramValueWritten,
  outermostParentheses,
  readObjectLiteralMember,
  skipParentheses,
  typeOnlyAlias,
} from './localParameterCallers';
import { inlineReactCallback } from './reactMemoCallbacks';
import { createSurfaceProps, suppliedProps } from './surfaceProps';
import { createTrustedCalls } from './trustedCalls';
import { createValueCallTargets } from './valueCallTargets';

import type { SourceContext } from '../source';
import type { FunctionRecord, SourceIndex } from '../sourceIndex';
import type { Opening } from './surfaceAdapters';
import type { Frame } from './surfaceTypes';

const MAX_RELAY_DEPTH = 4;
const MAX_CANDIDATES = 32;
const ERROR_BOUNDARY_FILE =
  /^src\/app\/(?:.+\/)?(?:global-)?error(?:\.spa)?\.tsx$/;

type ComponentFunction = (
  | ts.FunctionDeclaration
  | ts.ArrowFunction
  | ts.FunctionExpression
) & { body: ts.ConciseBody };
type InlineFunction = ts.ArrowFunction | ts.FunctionExpression;
type CallbackTarget =
  | { kind: 'function'; record: FunctionRecord }
  | { kind: 'inline'; body: InlineFunction };
type ComponentSites = {
  openings: readonly Opening[];
  /** JSX の使用箇所が無く、フレームワークだけが props を渡す default export か */
  isFrameworkMounted: boolean;
};
type PropReference = {
  fn: ComponentFunction;
  expression: ts.Expression;
  members: readonly string[];
};

const isComponentFunction = (node: ts.Node): node is ComponentFunction =>
  (ts.isFunctionDeclaration(node) || inlineFunction(node)) && !isNil(node.body);

const isOpening = (node: ts.Node): node is Opening =>
  ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node);

/** JSX供給元のない関数は、描画結果を返す構文から部品と確認する。 */
const hasRenderReturn = (fn: ComponentFunction) => {
  const renders = (input: ts.Expression): boolean => {
    const value = skipParentheses(input);
    return (
      ts.isJsxElement(value) ||
      ts.isJsxSelfClosingElement(value) ||
      ts.isJsxFragment(value) ||
      (value.kind === ts.SyntaxKind.NullKeyword &&
        fn.getSourceFile().languageVariant === ts.LanguageVariant.JSX) ||
      (ts.isConditionalExpression(value) &&
        (renders(value.whenTrue) || renders(value.whenFalse))) ||
      (ts.isBinaryExpression(value) &&
        value.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
        renders(value.right))
    );
  };
  if (!ts.isBlock(fn.body)) return renders(fn.body);
  const visit = (node: ts.Node): true | undefined => {
    if (ts.isFunctionLike(node)) return undefined;
    if (ts.isReturnStatement(node) && !isNil(node.expression))
      return renders(node.expression) ? true : undefined;
    return ts.forEachChild(node, visit);
  };
  return ts.forEachChild(fn.body, visit) === true;
};

/** JSXの利用箇所をすべて証明できる部品について、core用の供給元を逆引きする。 */
export const createComponentPropSuppliers = (
  context: SourceContext,
  index: SourceIndex,
  trusted = createTrustedCalls(context, index),
) => {
  const { checker } = context;
  const props = createSurfaceProps(checker, index);
  const valueTargets = createValueCallTargets(context, index);
  const sitesByFunction = new WeakMap<
    ComponentFunction,
    ComponentSites | undefined
  >();
  const emptyFrames = new WeakMap<ComponentFunction, Frame>();

  const defaultSymbol = (node: ts.Node) => {
    const module = checker.getSymbolAtLocation(node.getSourceFile());
    return isNil(module)
      ? undefined
      : checker
          .getExportsOfModule(module)
          .find(({ name }) => name === 'default');
  };
  /**
   * module の default export か。default export はフレームワーク（App Router の
   * page・layout・error など）や動的な読み込みが props を渡すので、JSX の使用箇所が
   * 0件でも「誰も渡さない」とは言えない。
   */
  const isModuleDefault = (fn: ComponentFunction, symbol: ts.Symbol) => {
    const exported = defaultSymbol(fn);
    if (isNil(exported)) return false;
    const target =
      (exported.flags & ts.SymbolFlags.Alias) !== 0
        ? checker.getAliasedSymbol(exported)
        : exported;
    if (target === symbol) return true;
    return (target.declarations ?? []).some(
      (declaration) =>
        declaration === fn ||
        (ts.isExportAssignment(declaration) &&
          checker.getSymbolAtLocation(
            skipParentheses(declaration.expression),
          ) === symbol),
    );
  };
  const boundSymbol = (node: ts.Node) => {
    const value = outermostParentheses(node);
    const parent = value.parent;
    if (
      ts.isVariableDeclaration(parent) &&
      parent.initializer === value &&
      ts.isIdentifier(parent.name) &&
      ts.isVariableDeclarationList(parent.parent) &&
      (parent.parent.flags & ts.NodeFlags.Const) !== 0
    )
      return checker.getSymbolAtLocation(parent.name);
    if (ts.isExportAssignment(parent) && !parent.isExportEquals)
      return defaultSymbol(parent);
    return undefined;
  };
  const memoWrapper = (value: ts.Node) => {
    const input = outermostParentheses(value);
    const parent = input.parent;
    return ts.isCallExpression(parent) &&
      parent.arguments[0] === input &&
      isNil(parent.questionDotToken) &&
      parent.arguments.length <= 2 &&
      !parent.arguments.some(ts.isSpreadElement) &&
      trusted.isReactMemo(parent.expression)
      ? parent
      : undefined;
  };

  const collectSites = (fn: ComponentFunction): ComponentSites | undefined => {
    const wrapper = memoWrapper(fn);
    const symbol = ts.isFunctionDeclaration(fn)
      ? isNil(fn.name)
        ? defaultSymbol(fn)
        : checker.getSymbolAtLocation(fn.name)
      : boundSymbol(wrapper ?? fn);
    const inner =
      ts.isFunctionExpression(fn) && !isNil(fn.name)
        ? checker.getSymbolAtLocation(fn.name)
        : undefined;
    if (isNil(symbol)) return undefined;
    const sites = new Set<Opening>();
    const active = new Set<ts.Symbol>();
    const visited = new Set<ts.Symbol>();
    const collect = (binding: ts.Symbol): boolean => {
      if (active.has(binding)) return false;
      if (visited.has(binding)) return true;
      if (binding.declarations?.length !== 1) return false;
      const references = collectProgramValueReferences(context, binding);
      if (isNil(references)) return false;
      active.add(binding);
      for (const reference of references) {
        const parent = reference.parent;
        if (isOpening(parent) && parent.tagName === reference) {
          if (isNil(index.filePath(parent))) return false;
          sites.add(parent);
          continue;
        }
        if (ts.isJsxClosingElement(parent) && parent.tagName === reference)
          continue;
        // memo(Foo)の結果も、同じくJSXからだけ利用される必要がある。
        const memo = memoWrapper(reference);
        const wrapped = isNil(memo) ? undefined : boundSymbol(memo);
        if (isNil(wrapped) || !collect(wrapped)) return false;
      }
      active.delete(binding);
      visited.add(binding);
      return true;
    };
    if (!collect(symbol) || (!isNil(inner) && !collect(inner)))
      return undefined;
    if (sites.size === 0 && isModuleDefault(fn, symbol))
      return { openings: [], isFrameworkMounted: true };
    return sites.size > 0 || !isNil(wrapper) || hasRenderReturn(fn)
      ? { openings: [...sites], isFrameworkMounted: false }
      : undefined;
  };
  const sitesFor = (fn: ComponentFunction) => {
    if (!sitesByFunction.has(fn)) sitesByFunction.set(fn, collectSites(fn));
    return sitesByFunction.get(fn);
  };
  const emptyFrame = (fn: ComponentFunction) => {
    const cached = emptyFrames.get(fn);
    if (!isNil(cached)) return cached;
    const ownerId = index.getFunction(fn)?.id ?? index.moduleId(fn);
    if (isNil(ownerId)) throw new Error('抽出対象外のpropsは読めません。');
    const frame: Frame = { ownerId, mountSiteIds: [] };
    props.register(frame, fn, { attributes: new Map(), children: [] });
    emptyFrames.set(fn, frame);
    return frame;
  };

  /** Next が error.tsx に渡す retry か。サーバーから取り直すだけで、アプリの関数は呼ばない。 */
  const isBoundaryRetry = (fn: ComponentFunction, name: unknown) =>
    name === 'retry' && ERROR_BOUNDARY_FILE.test(index.filePath(fn) ?? '');

  const propReference = (input: ts.Expression): PropReference | undefined => {
    // callbackが入れ子でも、実symbolに対応する外側のpropsまで調べる。
    for (let node = input.parent; !isNil(node); node = node.parent) {
      if (!isComponentFunction(node)) continue;
      const parameter = node.parameters[0];
      if (
        isNil(parameter) ||
        !isNil(parameter.dotDotDotToken) ||
        !isNil(parameter.initializer)
      )
        continue;
      const frame = emptyFrame(node);
      const members: string[] = [];
      let expression = skipParentheses(input);
      for (;;) {
        if (
          !ts.isIdentifier(expression) &&
          !ts.isPropertyAccessExpression(expression)
        )
          break;
        if (!isNil(props.propName(frame, expression)))
          return { fn: node, expression, members };
        if (!ts.isPropertyAccessExpression(expression)) break;
        members.unshift(expression.name.text);
        expression = skipParentheses(expression.expression);
      }
    }
    return undefined;
  };

  const framesByFunction = new WeakMap<
    ComponentFunction,
    WeakMap<Opening, Frame>
  >();
  const frameFor = (fn: ComponentFunction, site: Opening) => {
    let frames = framesByFunction.get(fn);
    if (isNil(frames)) {
      frames = new WeakMap();
      framesByFunction.set(fn, frames);
    }
    const cached = frames.get(site);
    if (!isNil(cached)) return cached;
    const frame: Frame = { ...emptyFrame(fn) };
    const children =
      ts.isJsxOpeningElement(site) && ts.isJsxElement(site.parent)
        ? site.parent.children
        : [];
    props.register(frame, fn, suppliedProps(site, children, frame, index));
    frames.set(site, frame);
    return frame;
  };

  /** すべての枝が確定した場合だけ結果を返す。空配列は供給なし・状態更新のみを表す。 */
  const resolve = (
    call: ts.CallExpression,
  ): readonly CallbackTarget[] | undefined => {
    const initial = propReference(call.expression);
    if (isNil(initial)) return undefined;
    const targets: CallbackTarget[] = [];
    const active = new Map<ComponentFunction, Set<string>>();
    let candidates = 0;
    const readTarget = (value: ts.Expression): boolean => {
      if (isNil(index.filePath(value))) return false;
      if (inlineFunction(value)) {
        targets.push({ kind: 'inline', body: value });
        return true;
      }
      const reference = ts.isIdentifier(value)
        ? value
        : ts.isPropertyAccessExpression(value) &&
            !isNil(trusted.importOrigin(value))
          ? value.name
          : undefined;
      if (!isNil(reference)) {
        const symbol = index.valueSymbol(reference);
        if (
          isNil(symbol) ||
          typeOnlyAlias(checker, symbol) ||
          isProgramValueWritten(context, symbol)
        )
          return false;
        const target = index.resolveSymbol(symbol);
        if (!isNil(target) && !ts.isConstructorDeclaration(target.node)) {
          const declaration = ts.isFunctionDeclaration(target.node)
            ? isNil(target.node.name)
              ? defaultSymbol(target.node)
              : checker.getSymbolAtLocation(target.node.name)
            : boundSymbol(target.node);
          if (
            !isNil(declaration) &&
            isProgramValueWritten(context, declaration)
          )
            return false;
          targets.push({ kind: 'function', record: target });
          return true;
        }
        const initializer = trusted.alias(value);
        const memo =
          !isNil(initializer) && ts.isCallExpression(initializer)
            ? inlineReactCallback(checker, initializer)
            : undefined;
        if (!isNil(memo)) {
          targets.push({ kind: 'inline', body: memo.body });
          return true;
        }
      }
      // `.bind` で束ねた関数は、束ねた元の関数を呼ぶ。
      const bound = valueTargets.boundValue(value);
      if (!isNil(bound)) {
        targets.push({ kind: 'function', record: bound });
        return true;
      }
      return trusted.isTrustedPropCallback(call, value);
    };
    const readValue = (
      input: ts.Expression,
      members: readonly string[],
      depth: number,
    ): boolean => {
      const value = skipParentheses(input);
      const relay = propReference(value);
      if (!isNil(relay))
        return readProp(
          { ...relay, members: [...relay.members, ...members] },
          depth + 1,
        );
      const [key, ...rest] = members;
      if (isNil(key)) return readTarget(value);
      const member = readObjectLiteralMember(value, key);
      if (isNil(member)) return false;
      return (
        member.kind === 'absent' || readValue(member.expression, rest, depth)
      );
    };
    const readProp = (reference: PropReference, depth: number): boolean => {
      const { fn, expression, members } = reference;
      if (depth > MAX_RELAY_DEPTH) return false;
      const empty = emptyFrame(fn);
      if (props.readProp(empty, expression)?.kind === 'unknown') return false;
      const sites = sitesFor(fn);
      if (isNil(sites)) return false;
      if (
        sites.isFrameworkMounted &&
        !isBoundaryRetry(fn, props.propName(empty, expression))
      )
        return false;
      const key = JSON.stringify([
        props.propName(empty, expression),
        ...members,
      ]);
      const keys = active.get(fn) ?? new Set<string>();
      if (keys.has(key)) return false;
      active.set(fn, keys);
      keys.add(key);
      for (const site of sites.openings) {
        const value = props.readProp(frameFor(fn, site), expression);
        if (
          isNil(value) ||
          value.kind === 'unknown' ||
          value.kind === 'runtime-local'
        )
          return false;
        if (value.kind === 'absent') continue;
        candidates++;
        if (
          candidates > MAX_CANDIDATES ||
          !readValue(value.expression, members, depth)
        )
          return false;
      }
      keys.delete(key);
      return true;
    };
    return readProp(initial, 0) ? targets : undefined;
  };
  return { resolve };
};
