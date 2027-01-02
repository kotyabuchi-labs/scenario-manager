import { isNil } from 'ramda';
import ts from 'typescript';

import { createCallbackAdapters } from './callbackAdapters';
import {
  readRhfFactory,
  readRhfInvocation,
  readTerminalFormSubmit,
} from './callbackFormSubmit';
import { finalizeCallbackResults } from './callbackResults';
import {
  branch,
  cloneTrace,
  createCallbackTruth,
  createHashSyntax,
  externalHref,
  inlineFunction,
  nodeEndpoint,
  walkLogical,
} from './callbackTruth';
import {
  createDependencyProvenance,
  unwrapExpression,
} from './dependencyProvenance';
import { createFactoryReturnMember } from './factoryReturnMember';
import { createHonoRoutes, honoTargetIds } from './honoRoutes';
import { createHrefFunctionReader, isExternalUrl } from './hrefFunctions';
import {
  createLocalParameterCallers,
  readObjectLiteralMember,
} from './localParameterCallers';
import { createReactContextValues } from './reactContextValues';
import { inlineReactCallback } from './reactMemoCallbacks';
import { DYNAMIC_ROUTE_SEGMENT, matchHrefRoutes } from './routes';
import { createCallFrames, readSuppliedMember } from './surfaceProps';
import { createTrustedCalls, timerKind } from './trustedCalls';
import { createZodConstructionReader } from './zodConstruction';

import type { FunctionNode } from '../sourceIndex';
import type { SurfaceEndpoint, SurfaceFlowStep } from '../surfaceSchema';
import type { Draft, IssueCode, Trace } from './callbackResults';
import type { Handler } from './callbackTruth';
import type {
  BoundValue,
  CallbackResolution,
  CallbackResolutionInput,
  Candidate,
  Frame,
  ReadLocalCondition,
  ReadProp,
} from './surfaceTypes';

const MAX_DEPTH = 32;
const MAX_VISITS = 1_024;
/**
 * どの保存も通る共通の処理（送る・確かめる・入力を残してログインを案内する）の置き場所。
 * 短く、画面ごとに変わらないので、探索の上限に数えない。上限は、その画面の処理の長さだけで決まる。
 */
const SHARED_SAVE_FILES = [
  'src/lib/api/',
  'src/lib/confirmSave.ts',
  'src/lib/sendNewRow.ts',
  'src/lib/saveFailureMessage.ts',
  'src/lib/formDraft.ts',
  'src/components/blocks/AuthPrompt/',
];
/** 共通の処理だけで使ってよい長さ。枝分かれが増えて終わらなくなるのを防ぐ */
const MAX_SHARED_VISITS = 4_096;
const isSharedSave = (owner: SurfaceEndpoint) =>
  owner.kind === 'node' &&
  SHARED_SAVE_FILES.some((file) => owner.nodeId.startsWith(`function:${file}`));

/** 何もしない既定の値か（null・undefined・中身の無い関数）。 */
const isInert = (value: ts.Expression) =>
  value.kind === ts.SyntaxKind.NullKeyword ||
  (ts.isIdentifier(value) && value.text === 'undefined') ||
  (ts.isArrowFunction(value) &&
    ts.isBlock(value.body) &&
    value.body.statements.length === 0);

/** 実際のmountから供給された値を保ち、操作ごとの可能なcallback経路を観測する。 */
export const resolveSurfaceCallbacks = ({
  context,
  index,
  candidates,
  readProp: readMountProp,
  readLocalCondition: readMountCondition,
  nodes,
  edges,
}: CallbackResolutionInput): CallbackResolution => {
  const adapters = createCallbackAdapters(context, index);
  const trusted = createTrustedCalls(context, index, { surface: true });
  const factoryReturns = createFactoryReturnMember(context, index, trusted);
  const zod = createZodConstructionReader(
    context,
    index,
    createDependencyProvenance(context, index),
    trusted,
    { allowExternal: false },
  );
  // 候補がそれぞれちょうど1つのページに当たるときだけ、すべてを遷移先にする。
  const hrefPaths = createHrefFunctionReader(context, index, {
    allowUnion: true,
  });
  const contexts = createReactContextValues(context, index);
  /**
   * 描いた木の中に Provider が無いときに使う、アプリでただ1つの Provider。
   * 画面の入口は外枠（layout）の外側から描くので、外枠に置いた Provider が木に現れない。
   */
  const onlyProvider = (
    {
      defaultValue,
      providers,
    }: NonNullable<ReturnType<typeof contexts.read>>['context'],
    frame: Frame,
  ) => {
    const [provider, ...others] = providers;
    // 既定の値が何かをするなら、Provider の外で使われたときの行き先を落としてしまう
    if (isNil(provider) || others.length > 0 || !isInert(defaultValue))
      return undefined;
    const owner = ts.findAncestor(
      provider.opening,
      (node) => !isNil(index.getFunction(node)),
    );
    const ownerId = isNil(owner) ? undefined : index.getFunction(owner)?.id;
    return isNil(ownerId)
      ? undefined
      : {
          value: provider.value,
          frame: { ownerId, mountSiteIds: frame.mountSiteIds },
        };
  };
  const apis = new Map<string, string>(
    nodes.flatMap(({ kind, method, url, id }) =>
      kind === 'api' ? [[`${method} ${url}`, id] as const] : [],
    ),
  );
  /** 文字列の URL を書いた fetch が呼ぶ、アプリの API の入口。 */
  const fetchedApi = (call: ts.CallExpression) => {
    const [input, init] = call.arguments;
    const callee = call.expression;
    const declaration = ts.isIdentifier(callee)
      ? index.valueSymbol(callee)?.valueDeclaration
      : undefined;
    if (
      isNil(declaration) ||
      !ts.isFunctionDeclaration(declaration) ||
      declaration.name?.text !== 'fetch' ||
      !context.program.isSourceFileDefaultLibrary(
        declaration.getSourceFile(),
      ) ||
      isNil(input) ||
      !ts.isStringLiteralLike(input)
    )
      return undefined;
    if (isNil(init)) return apis.get(`GET ${input.text}`);
    if (
      !ts.isObjectLiteralExpression(init) ||
      init.properties.some(({ name }) => isNil(trusted.staticName(name)))
    )
      return undefined;
    const method = init.properties.find(
      ({ name }) => trusted.staticName(name) === 'method',
    );
    if (isNil(method)) return apis.get(`GET ${input.text}`);
    return ts.isPropertyAssignment(method) &&
      ts.isStringLiteralLike(method.initializer)
      ? apis.get(`${method.initializer.text} ${input.text}`)
      : undefined;
  };
  const localParameterCallers = createLocalParameterCallers(context);
  const hono = createHonoRoutes(context, index);
  const callFrames = createCallFrames(context, index);
  const readProp: ReadProp = (frame, expression) =>
    readMountProp(callFrames.mountFrame(frame), expression);
  const readCallbackMember: ReadProp = (frame, expression) =>
    readSuppliedMember(frame, expression, readProp, (value, key) => {
      const returned = factoryReturns.readMember(value.expression, key);
      if (!isNil(returned))
        return {
          ...value,
          expression: returned.expression,
          frame: callFrames.forCall(value.frame, returned.fn, returned.call),
        };
      let object = unwrapExpression(value.expression);
      const seen = new Set<ts.Expression>();
      while (ts.isIdentifier(object)) {
        if (
          seen.has(object) ||
          trusted.isReassigned(object) ||
          trusted.hasPropertyWrite(object, key)
        )
          return undefined;
        seen.add(object);
        const alias = trusted.alias(object);
        if (isNil(alias)) return undefined;
        object = unwrapExpression(alias);
      }
      const member = readObjectLiteralMember(object, key);
      return member?.kind === 'bound'
        ? { ...value, expression: member.expression }
        : undefined;
    });
  const readLocalCondition: ReadLocalCondition = (frame, expression) =>
    readMountCondition?.(callFrames.mountFrame(frame), expression);
  const core = new Map(nodes.map((node) => [node.id, node]));
  const actions = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.kind !== 'exports' || core.get(edge.from)?.kind !== 'action')
      continue;
    actions.set(edge.to, [...(actions.get(edge.to) ?? []), edge.from]);
  }
  const routes = new Map<string, string[]>();
  for (const { kind, navigation, url, id } of nodes) {
    if (kind !== 'page' || navigation === 'intercepted' || isNil(url)) continue;
    routes.set(url, [...(routes.get(url) ?? []), id]);
  }
  const hashSyntax = createHashSyntax(index);
  const isSegmentReference = (value: ts.Expression): boolean =>
    ts.isIdentifier(value) ||
    (ts.isPropertyAccessExpression(value) &&
      !value.questionDotToken &&
      isSegmentReference(value.expression));
  /** 差し込みが変数や属性の参照だけで、値が文字列か数値に決まっているか。 */
  const isSegmentValue = (expression: ts.Expression) => {
    const value = unwrapExpression(expression);
    if (!isSegmentReference(value)) return false;
    const type = context.checker.getTypeAtLocation(value);
    return (type.isUnion() ? type.types : [type]).every(
      (part) =>
        (part.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike)) !==
        0,
    );
  };
  /**
   * `/sessions/${id}` のように、差し込みが区切り1つをまるごと占めるテンプレートを、
   * その位置だけが動的な区切り（[id]）のページ1つに対応づける。
   * `/users/@${name}` の `@` は差し込みの一部とみなす。`@` で始まるフォルダーは URL に出ないスロットなので、
   * `@` で始まる区切りに当たるのは動的なページだけになる。
   */
  const templateRoute = (template: ts.TemplateExpression) => {
    const SLOT = DYNAMIC_ROUTE_SEGMENT;
    const texts = [
      template.head.text,
      ...template.templateSpans.map(({ literal }) => literal.text),
    ];
    if (
      texts.some((text) => /[?#[\]\\]/u.test(text)) ||
      !template.templateSpans.every(({ expression }) =>
        isSegmentValue(expression),
      )
    )
      return undefined;
    const pattern = texts
      .join(SLOT)
      .split('/')
      .map((part) => (part === `@${SLOT}` ? SLOT : part));
    if (
      pattern[0] !== '' ||
      pattern.some((part) => part.includes(SLOT) && part !== SLOT)
    )
      return undefined;
    return matchHrefRoutes([pattern.join('/')], nodes)?.[0];
  };

  const analyze = (
    candidate: Candidate,
    rhfRole: 'valid' | 'invalid' = 'valid',
  ): Draft => {
    const { site } = candidate;
    const initial: Trace = {
      flow: [...candidate.renderFlow],
      syntax: [],
      targets: new Set(),
      issues: [],
      omitted: false,
      external: false,
      visits: 0,
      sharedVisits: 0,
    };
    const from: SurfaceEndpoint = { kind: 'site', siteId: site.id };
    const anonymous: SurfaceEndpoint = { kind: 'handler', siteId: site.id };
    const syntax = (trace: Trace, node: ts.Node) => {
      trace.syntax.push(hashSyntax(node));
    };
    const issue = (trace: Trace, node: ts.Node, code: IssueCode) => {
      syntax(trace, node);
      if (
        !trace.issues.some((item) => item.node === node && item.code === code)
      )
        trace.issues.push({ code, node });
    };
    const flow = (
      trace: Trace,
      kind: SurfaceFlowStep['kind'],
      from: SurfaceEndpoint,
      to: SurfaceEndpoint,
      node: ts.Node,
    ) => trace.flow.push({ kind, from, to, source: index.location(node) });
    const endpoint = (fn: FunctionNode) => {
      const record = index.getFunction(fn);
      return !isNil(record) && core.has(record.id)
        ? nodeEndpoint(record.id)
        : anonymous;
    };

    const chase = (
      trace: Trace,
      value: BoundValue,
      initialFrom: SurfaceEndpoint,
      absenceIsSafe: boolean,
      occurrence?: ts.Node,
      shouldKeepAssertion = false,
    ): Handler | undefined => {
      let current = value;
      let previous = initialFrom;
      let supplied = false;
      const seen = new Map<Frame, Set<ts.Node>>();
      for (let depth = 0; depth < MAX_DEPTH; depth++) {
        if (current.kind === 'runtime-local') return undefined;
        if (current.kind === 'absent') {
          if (absenceIsSafe || isNil(occurrence)) trace.omitted = true;
          else issue(trace, occurrence, 'SURFACE_CALLBACK_CALL_UNKNOWN');
          return undefined;
        }
        if (current.kind === 'unknown') {
          issue(trace, current.node, 'SURFACE_CALLBACK_UNKNOWN');
          return undefined;
        }
        const { frame } = current;
        const expression = shouldKeepAssertion
          ? current.expression
          : unwrapExpression(current.expression);
        const frameNodes = seen.get(frame) ?? new Set<ts.Node>();
        if (frameNodes.has(expression)) {
          issue(trace, expression, 'SURFACE_CALLBACK_TRUNCATED');
          return undefined;
        }
        frameNodes.add(expression);
        seen.set(frame, frameNodes);
        const parameter = callFrames.readParameter(frame, expression);
        if (!isNil(parameter)) {
          supplied = true;
          syntax(trace, expression);
          current = parameter;
          continue;
        }
        const directProp = readProp(frame, expression);
        const prop = directProp ?? readCallbackMember(frame, expression);
        if (isNil(directProp) && prop?.kind === 'unknown')
          return { expression, frame, from: previous };
        if (prop?.kind === 'runtime-local') return undefined;
        if (!isNil(prop)) {
          supplied = true;
          const declaration = index.valueSymbol(expression)?.valueDeclaration;
          const name =
            adapters.propName(expression) ??
            (!isNil(declaration) &&
            ts.isParameter(declaration) &&
            ts.isIdentifier(expression)
              ? expression.text
              : undefined);
          if (isNil(name)) {
            issue(trace, expression, 'SURFACE_CALLBACK_UNKNOWN');
            return undefined;
          }
          syntax(trace, expression);
          const slot: SurfaceEndpoint = {
            kind: 'prop',
            ownerId: frame.ownerId,
            name,
          };
          flow(trace, 'invoke-prop', previous, slot, occurrence ?? expression);
          if (prop.kind === 'bound') {
            const fn = index.resolveFunction(unwrapExpression(prop.expression));
            trace.flow.push({
              kind: 'pass-prop',
              from: isNil(fn) ? anonymous : endpoint(fn.node),
              to: slot,
              source: prop.source,
            });
          }
          previous = slot;
          current = prop;
          continue;
        }
        const reading = contexts.read(expression);
        if (!isNil(reading)) {
          const provider =
            frame.contextValues?.get(reading.context.declaration) ??
            onlyProvider(reading.context, frame);
          const value = isNil(provider)
            ? reading.context.providers.length === 0
              ? reading.context.defaultValue
              : undefined
            : provider.value;
          const resolved = isNil(value)
            ? undefined
            : contexts.memberValue(value, reading.member);
          if (!isNil(resolved)) {
            syntax(trace, expression);
            current = {
              ...current,
              expression: resolved,
              frame: provider?.frame ?? frame,
            };
            continue;
          }
          // 未解決のContextは既存の呼出位置で診断する。
          return { expression, frame, from: previous };
        }
        if (supplied && adapters.isReassigned(expression))
          return { expression, frame, from: previous };
        const alias = adapters.alias(expression);
        if (!isNil(alias)) {
          syntax(trace, expression);
          current = { ...current, expression: alias };
          continue;
        }
        if (ts.isIdentifier(expression)) {
          const binding = index.valueSymbol(expression)?.valueDeclaration;
          const returned =
            !isNil(binding) && ts.isBindingElement(binding)
              ? index.hookReturnValue(binding)
              : undefined;
          if (!isNil(returned) && !adapters.isReassigned(expression)) {
            syntax(trace, expression);
            const call =
              !isNil(binding) &&
              ts.isBindingElement(binding) &&
              ts.isVariableDeclaration(binding.parent.parent)
                ? binding.parent.parent.initializer
                : undefined;
            const fn =
              !isNil(call) && ts.isCallExpression(call)
                ? index.resolveFunction(call.expression)?.node
                : undefined;
            const returnedFrame =
              !isNil(fn) && !isNil(call) && ts.isCallExpression(call)
                ? callFrames.forCall(frame, fn, call)
                : frame;
            current = {
              ...current,
              expression: returned,
              frame: returnedFrame,
            };
            continue;
          }
        }
        const returned = factoryReturns.read(expression);
        if (!isNil(returned)) {
          supplied = true;
          syntax(trace, expression);
          current = {
            ...current,
            expression: returned.expression,
            frame: callFrames.forCall(frame, returned.fn, returned.call),
          };
          continue;
        }
        if (ts.isCallExpression(expression)) {
          const target =
            inlineReactCallback(context.checker, expression)?.body ??
            adapters.bindReceiver(expression);
          if (!isNil(target)) {
            syntax(trace, expression);
            current = { ...current, expression: target };
            continue;
          }
        }
        if (
          supplied &&
          trusted.isTrustedPropCallback(
            !isNil(occurrence) && ts.isCallExpression(occurrence)
              ? occurrence
              : undefined,
            expression,
          )
        )
          return undefined;
        return { expression, frame, from: previous };
      }
      if (current.kind === 'bound')
        issue(trace, current.expression, 'SURFACE_CALLBACK_TRUNCATED');
      return undefined;
    };

    const navigate = (
      trace: Trace,
      href: ts.Expression,
      caller: SurfaceEndpoint,
      frame: Frame,
    ) => {
      let value = href;
      while (ts.isParenthesizedExpression(value)) value = value.expression;
      syntax(trace, value);
      if (ts.isStringLiteralLike(value)) {
        if (externalHref.test(value.text)) {
          trace.external = true;
          return;
        }
        // ページの中の位置（#）は、移る先のページを変えない
        const path = value.text.replace(/#.*$/u, '');
        if (path.startsWith('/') && !/[?[\]\\]/u.test(path)) {
          const matched = routes.get(path);
          const id = matched?.length === 1 ? matched[0] : undefined;
          if (!isNil(id)) {
            trace.targets.add(id);
            flow(trace, 'navigate-to', caller, nodeEndpoint(id), value);
            return;
          }
        }
      }
      const id = ts.isTemplateExpression(value)
        ? templateRoute(value)
        : undefined;
      if (!isNil(id)) {
        trace.targets.add(id);
        flow(trace, 'navigate-to', caller, nodeEndpoint(id), value);
        return;
      }
      // 引数はこの mount の供給値だけをたどり、診断の anchor は元の href に保つ。
      const resolveArgument = (input: ts.Expression) => {
        let expression = input;
        let argumentFrame = frame;
        const seen = new Set<ts.Node>();
        for (let depth = 0; depth < MAX_DEPTH; depth++) {
          if (seen.has(expression)) break;
          seen.add(expression);
          const prop = readProp(argumentFrame, expression);
          if (prop?.kind === 'bound') {
            expression = unwrapExpression(prop.expression);
            argumentFrame = prop.frame;
            continue;
          }
          if (!isNil(prop) || adapters.isReassigned(expression)) break;
          const alias = adapters.alias(expression);
          if (isNil(alias)) break;
          expression = unwrapExpression(alias);
        }
        return expression;
      };
      const paths = hrefPaths(value, resolveArgument);
      if (paths?.every(isExternalUrl)) {
        trace.external = true;
        return;
      }
      const targets = isNil(paths) ? undefined : matchHrefRoutes(paths, nodes);
      if (!isNil(targets) && targets.length > 0) {
        for (const target of targets) {
          trace.targets.add(target);
          flow(trace, 'navigate-to', caller, nodeEndpoint(target), value);
        }
        return;
      }
      issue(trace, value, 'SURFACE_CALLBACK_NAVIGATION_UNKNOWN');
    };
    const active = new Set<ts.Node>();
    const formSubmit = readTerminalFormSubmit(
      context.checker,
      candidate,
      adapters,
    );
    let validation: Draft['branches'] | undefined;
    let invokedRhf = false;
    const interpret = (trace: Trace, handler: Handler, occurrence: ts.Node) => {
      const { expression, frame, from } = handler;
      if (active.size >= MAX_DEPTH || trace.visits >= MAX_VISITS) {
        issue(trace, occurrence, 'SURFACE_CALLBACK_TRUNCATED');
        return;
      }
      if (ts.isConditionalExpression(expression)) {
        if (active.has(expression)) {
          issue(trace, occurrence, 'SURFACE_CALLBACK_TRUNCATED');
          return;
        }
        syntax(trace, expression);
        const choice = truth(trace, expression.condition, frame);
        if (isNil(choice)) walk(trace, expression.condition, frame, from);
        active.add(expression);
        try {
          for (const arm of isNil(choice)
            ? [expression.whenTrue, expression.whenFalse]
            : [choice ? expression.whenTrue : expression.whenFalse]) {
            const result = unwrapExpression(arm);
            if (
              !isNil(choice) &&
              !isNil(
                readLocalCondition?.(
                  frame,
                  unwrapExpression(expression.condition),
                ),
              ) &&
              ts.isIdentifier(result) &&
              result.text === 'undefined' &&
              isNil(
                context.checker.getSymbolAtLocation(result)?.valueDeclaration,
              )
            ) {
              trace.omitted = true;
              continue;
            }
            const resolved = chase(
              trace,
              {
                kind: 'bound',
                expression: arm,
                frame,
                source: index.location(arm),
              },
              from,
              false,
              arm,
            );
            if (!isNil(resolved)) interpret(trace, resolved, arm);
          }
        } finally {
          active.delete(expression);
        }
        return;
      }
      const symbol = ts.isIdentifier(expression)
        ? index.valueSymbol(expression)
        : undefined;
      const callback = isNil(symbol)
        ? undefined
        : frame.parameterCallbacks?.get(symbol);
      if (!isNil(callback)) {
        interpret(trace, { expression: callback, frame, from }, occurrence);
        return;
      }
      const record = adapters.isTypeOnlyReference(expression)
        ? undefined
        : isNil(symbol)
          ? index.resolveFunction(expression)
          : index.resolveSymbol(symbol);
      const fn =
        record?.node ?? (inlineFunction(expression) ? expression : undefined);
      if (isNil(fn) || ts.isConstructorDeclaration(fn) || !index.filePath(fn)) {
        issue(trace, occurrence, 'SURFACE_CALLBACK_UNKNOWN');
        return;
      }
      if (ts.isIdentifier(expression) && adapters.isReassigned(expression)) {
        issue(trace, occurrence, 'SURFACE_CALLBACK_UNKNOWN');
        return;
      }
      const ids = isNil(record) ? undefined : actions.get(record.id);
      if (!isNil(ids) && !isNil(record)) {
        const target = adapters.actionTarget(expression, record, ids, core);
        if (isNil(target))
          issue(trace, occurrence, 'SURFACE_CALLBACK_ACTION_AMBIGUOUS');
        else {
          trace.targets.add(target);
          flow(trace, 'invoke-handler', from, nodeEndpoint(target), occurrence);
        }
        return;
      }
      if (active.has(fn)) {
        issue(trace, occurrence, 'SURFACE_CALLBACK_TRUNCATED');
        return;
      }
      const target = endpoint(fn);
      flow(trace, 'invoke-handler', from, target, occurrence);
      syntax(trace, fn);
      const previous = frame.parameterCallbacks;
      const bindings = ts.isCallExpression(occurrence)
        ? localParameterCallers.forCall(fn, occurrence)
        : undefined;
      const bodyFrame = ts.isCallExpression(occurrence)
        ? callFrames.forCall(frame, fn, occurrence)
        : frame;
      // props の供給は frame の同一性で管理するため、本文の間だけ引数を結ぶ。
      if (!isNil(bindings))
        bodyFrame.parameterCallbacks = new Map([
          ...(previous ?? []),
          ...bindings,
        ]);
      active.add(fn);
      try {
        walk(trace, fn.body, bodyFrame, target);
      } finally {
        active.delete(fn);
        if (!isNil(bindings)) {
          if (isNil(previous)) delete bodyFrame.parameterCallbacks;
          else bodyFrame.parameterCallbacks = previous;
        }
      }
    };

    const truth = createCallbackTruth(
      index,
      readProp,
      syntax,
      readLocalCondition,
    );
    const walkCall = (
      trace: Trace,
      call: ts.CallExpression,
      frame: Frame,
      owner: SurfaceEndpoint,
    ) => {
      syntax(trace, call);
      if (
        !isNil(formSubmit) &&
        active.size === 1 &&
        active.has(formSubmit.handler)
      ) {
        if (formSubmit.eventMethods.has(call)) return;
        if (formSubmit.invocation === call) {
          const valid = cloneTrace(trace);
          interpret(
            valid,
            { expression: formSubmit.valid, frame, from: owner },
            call,
          );
          // invalidコールバックがない場合も、RHF自身の検証失敗経路がある。
          validation = [
            branch('valid', valid),
            branch('invalid', cloneTrace(trace)),
          ];
          return;
        }
      }
      const factory = readRhfInvocation(call, adapters);
      if (!isNil(factory)) {
        if (unwrapExpression(call.expression) === factory)
          for (const argument of factory.arguments)
            walk(trace, argument, frame, owner);
        for (const argument of call.arguments)
          walk(trace, argument, frame, owner);
        if (invokedRhf) {
          issue(trace, call, 'SURFACE_CALLBACK_UNKNOWN');
          return;
        }
        invokedRhf = true;
        const handler = factory.arguments[rhfRole === 'valid' ? 0 : 1];
        if (!isNil(handler)) {
          const resolved = chase(
            trace,
            {
              kind: 'bound',
              expression: handler,
              frame,
              source: index.location(handler),
            },
            owner,
            false,
            handler,
          );
          if (!isNil(resolved)) interpret(trace, resolved, handler);
        }
        return;
      }
      // const に保存する送信関数は、戻り値が実際に呼ばれた箇所で追う。
      if (
        ts.isVariableDeclaration(call.parent) &&
        call.parent.initializer === call &&
        ts.isVariableDeclarationList(call.parent.parent) &&
        (call.parent.parent.flags & ts.NodeFlags.Const) !== 0 &&
        !isNil(readRhfFactory(call, adapters))
      ) {
        for (const argument of call.arguments)
          walk(trace, argument, frame, owner);
        return;
      }
      if (!isNil(contexts.readCall(call))) return;
      const callee = unwrapExpression(call.expression);
      const trusted = adapters.trustedKind(call);
      const isDomOperation = trusted === 'event' || trusted === 'focus';
      if (
        !isDomOperation &&
        (ts.isElementAccessExpression(callee) ||
          ts.isPropertyAccessExpression(callee)) &&
        callee.questionDotToken
      ) {
        const wasOmitted = trace.omitted;
        trace.omitted = false;
        const receiver = chase(
          trace,
          {
            kind: 'bound',
            expression: callee.expression,
            frame,
            source: index.location(callee.expression),
          },
          owner,
          true,
          callee,
        );
        const receiverWasOmitted = trace.omitted;
        trace.omitted ||= wasOmitted;
        if (isNil(receiver) && receiverWasOmitted) return;
      }
      if (ts.isCallExpression(callee)) {
        if (isNil(adapters.bindReceiver(callee)))
          walk(trace, callee, frame, owner);
        else
          for (const argument of callee.arguments)
            walk(trace, argument, frame, owner);
      }
      if (
        ts.isPropertyAccessExpression(callee) ||
        ts.isElementAccessExpression(callee)
      )
        ts.forEachChild(callee, (child) => {
          walk(trace, child, frame, owner);
        });
      if (!isDomOperation && call.questionDotToken) {
        const wasOmitted = trace.omitted;
        trace.omitted = false;
        const optional = chase(
          trace,
          {
            kind: 'bound',
            expression: call.expression,
            frame,
            source: index.location(call.expression),
          },
          owner,
          true,
          call,
        );
        const callWasOmitted = trace.omitted;
        trace.omitted ||= wasOmitted;
        if (isNil(optional) && callWasOmitted) return;
      }
      for (const argument of call.arguments)
        walk(trace, argument, frame, owner);
      if (timerKind(context, call) === 'schedule') {
        const argument = call.arguments[0];
        const callback = isNil(argument)
          ? undefined
          : unwrapExpression(argument);
        if (
          isNil(callback) ||
          (!inlineFunction(callback) && !ts.isIdentifier(callback)) ||
          (ts.isIdentifier(callback) &&
            (adapters.isReassigned(callback) ||
              adapters.isTypeOnlyReference(callback) ||
              !isNil(readProp(frame, callback))))
        ) {
          issue(trace, call, 'SURFACE_CALLBACK_UNKNOWN');
          return;
        }
        const resolved = chase(
          trace,
          {
            kind: 'bound',
            expression: callback,
            frame,
            source: index.location(callback),
          },
          owner,
          false,
          call,
        );
        if (!isNil(resolved)) {
          if (
            inlineFunction(resolved.expression) ||
            ts.isIdentifier(resolved.expression)
          )
            interpret(trace, resolved, call);
          else issue(trace, call, 'SURFACE_CALLBACK_UNKNOWN');
        }
        return;
      }
      const client = hono.readClientCall(call);
      if (!isNil(client)) {
        if (isNil(client.route)) issue(trace, call, 'SURFACE_CALLBACK_UNKNOWN');
        else
          for (const target of honoTargetIds(client.route)) {
            trace.targets.add(target);
            flow(trace, 'invoke-handler', owner, nodeEndpoint(target), call);
          }
        return;
      }
      const apiId = fetchedApi(call);
      if (!isNil(apiId)) {
        trace.targets.add(apiId);
        flow(trace, 'invoke-handler', owner, nodeEndpoint(apiId), call);
        return;
      }
      // 自作の関数を通らない検証だけを通す。自作の関数を通る検証は、下で未解決にする。
      if (zod.read(call)?.length === 0) return;
      if (trusted === 'pure' || trusted === 'query-cache') {
        // 配列の some・sort や setQueriesData の updater などに渡したその場の関数は、
        // その場で呼ばれるので中身もたどる。
        walkInlineBodies(trace, call.arguments, frame, owner);
      }
      // OAuth の開始など、アプリの外へ出る呼び出しは外部への遷移として記録する。
      if (trusted === 'external-navigation') trace.external = true;
      if (!isNil(trusted)) return;
      const kind = adapters.callKind(call.expression);
      const argument = call.arguments[0];
      if (
        kind === 'transition' &&
        call.arguments.length === 1 &&
        !isNil(argument) &&
        (inlineFunction(argument) ||
          (!call.questionDotToken &&
            ts.isIdentifier(callee) &&
            isNil(adapters.alias(callee)) &&
            ts.isIdentifier(argument) &&
            !adapters.isReassigned(callee) &&
            !adapters.isTypeOnlyReference(argument) &&
            !adapters.isReassigned(argument) &&
            isNil(readProp(frame, argument)) &&
            context.checker
              .getSymbolAtLocation(argument)
              ?.declarations?.some(ts.isImportSpecifier) &&
            actions.has(index.resolveFunction(argument)?.id ?? '')))
      ) {
        interpret(trace, { expression: argument, frame, from: owner }, call);
        return;
      }
      if (kind === 'navigation' && !isNil(argument)) {
        navigate(trace, argument, owner, frame);
        return;
      }
      if (!isNil(kind)) {
        issue(trace, call, 'SURFACE_CALLBACK_CALL_UNKNOWN');
        return;
      }
      const resolved = chase(
        trace,
        {
          kind: 'bound',
          expression: call.expression,
          frame,
          source: index.location(call.expression),
        },
        owner,
        !isNil(call.questionDotToken),
        call,
      );
      if (!isNil(resolved)) interpret(trace, resolved, call);
    };
    /** 標準ライブラリにその場で渡した関数の中身をたどる。 */
    function walkInlineBodies(
      trace: Trace,
      args: readonly ts.Expression[],
      frame: Frame,
      owner: SurfaceEndpoint,
    ) {
      for (const item of args)
        if (ts.isArrowFunction(item) || ts.isFunctionExpression(item))
          walk(trace, item.body, frame, owner);
    }
    function walk(
      trace: Trace,
      node: ts.Node,
      frame: Frame,
      owner: SurfaceEndpoint,
    ): boolean {
      const isShared = isSharedSave(owner);
      const visits = isShared ? ++trace.sharedVisits : ++trace.visits;
      const limit = isShared ? MAX_SHARED_VISITS : MAX_VISITS;
      if (visits > limit) {
        if (visits === limit + 1)
          issue(trace, node, 'SURFACE_CALLBACK_TRUNCATED');
        return true;
      }
      if (ts.isFunctionLike(node)) return false;
      if (ts.isBlock(node))
        return node.statements.some((item) => walk(trace, item, frame, owner));
      if (ts.isIfStatement(node)) {
        const choice = truth(trace, node.expression, frame);
        if (choice === true)
          return walk(trace, node.thenStatement, frame, owner);
        if (choice === false)
          return (
            !isNil(node.elseStatement) &&
            walk(trace, node.elseStatement, frame, owner)
          );
        walk(trace, node.expression, frame, owner);
        const stops = walk(trace, node.thenStatement, frame, owner);
        return (
          !isNil(node.elseStatement) &&
          walk(trace, node.elseStatement, frame, owner) &&
          stops
        );
      }
      if (ts.isConditionalExpression(node)) {
        const choice = truth(trace, node.condition, frame);
        if (isNil(choice)) walk(trace, node.condition, frame, owner);
        if (isNil(choice)) {
          walk(trace, node.whenTrue, frame, owner);
          walk(trace, node.whenFalse, frame, owner);
        } else
          walk(trace, choice ? node.whenTrue : node.whenFalse, frame, owner);
        return false;
      }
      if (
        ts.isBinaryExpression(node) &&
        walkLogical(trace, node, frame, owner, truth, walk)
      )
        return false;
      if (ts.isCallExpression(node)) walkCall(trace, node, frame, owner);
      else
        ts.forEachChild(node, (child) => {
          walk(trace, child, frame, owner);
        });
      if (ts.isNewExpression(node) && !adapters.isQueryConstruction(node)) {
        if (adapters.isPureConstruction(node))
          // new Promise に渡したその場の関数は、作ったときに呼ばれるので中身もたどる。
          walkInlineBodies(trace, node.arguments ?? [], frame, owner);
        else issue(trace, node, 'SURFACE_CALLBACK_CALL_UNKNOWN');
      }
      return ts.isReturnStatement(node) || ts.isThrowStatement(node);
    }

    const isNavigation =
      site.kind === 'interaction' && site.event === 'navigate';
    const value = chase(
      initial,
      candidate.value,
      from,
      true,
      undefined,
      isNavigation,
    );
    if (isNil(value))
      return { candidate, branches: [branch('handler', initial)] };
    const { expression, frame } = value;
    if (isNavigation) {
      navigate(initial, expression, value.from, frame);
      return { candidate, branches: [branch('handler', initial)] };
    }
    syntax(initial, expression);
    if (
      site.kind === 'interaction' &&
      site.event === 'form-action' &&
      ts.isStringLiteralLike(expression)
    ) {
      initial.external = externalHref.test(expression.text);
      return { candidate, branches: [branch('handler', initial)] };
    }
    if (
      ts.isCallExpression(expression) &&
      adapters.callKind(expression.expression) === 'rhf' &&
      expression.arguments.length >= 1 &&
      expression.arguments.length <= 2 &&
      !expression.arguments.some(ts.isSpreadElement)
    ) {
      syntax(initial, expression);
      const roles = ['valid', 'invalid'] as const;
      return {
        candidate,
        branches: roles.flatMap((role, position) => {
          const argument = expression.arguments[position];
          if (isNil(argument)) return [];
          const trace = cloneTrace(initial);
          const handler = chase(
            trace,
            {
              kind: 'bound',
              expression: argument,
              frame,
              source: index.location(argument),
            },
            value.from,
            false,
            argument,
          );
          if (!isNil(handler)) interpret(trace, handler, argument);
          return [branch(role, trace)];
        }),
      };
    }
    interpret(initial, value, expression);
    if (invokedRhf) {
      const branches = [branch(rhfRole, initial)];
      // 検証成功と失敗のそれぞれで、呼出後の処理も同じ frame から追う。
      if (rhfRole === 'valid')
        branches.push(...analyze(candidate, 'invalid').branches);
      return { candidate, branches };
    }
    return { candidate, branches: validation ?? [branch('handler', initial)] };
  };

  return finalizeCallbackResults(
    index,
    candidates.map((candidate) => analyze(candidate)),
  );
};
