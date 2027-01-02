import { isNil } from 'ramda';
import ts from 'typescript';

import { createDiagnosticAnchors } from '../diagnosticAnchors';
import { sideEffectAssetPath } from '../source';
import { readRhfFactory, readRhfInvocation } from './callbackFormSubmit';
import { createComponentPropSuppliers } from './componentPropSuppliers';
import { createDatabaseResolver } from './database';
import {
  createDependencyProvenance,
  unwrapExpression,
} from './dependencyProvenance';
import { createFactoryReturnMember } from './factoryReturnMember';
import { createHonoRoutes, honoTargetIds } from './honoRoutes';
import { createHrefFunctionReader } from './hrefFunctions';
import {
  createLocalParameterCallers,
  createProgramParameterCallers,
  isProgramValueWritten,
  typeOnlyAlias,
} from './localParameterCallers';
import { createReactCacheReader } from './reactCache';
import { createReactContextValues } from './reactContextValues';
import { createReactEffectLocals } from './reactEffectLocals';
import {
  createReactMemoCallbacks,
  inlineReactCallback,
} from './reactMemoCallbacks';
import { extractRoutes, matchHrefRoutes } from './routes';
import { isArrayOrTupleType, standardMethod } from './standardLibrary';
import { createTrustedCalls, timerKind } from './trustedCalls';
import { createValueCallTargets } from './valueCallTargets';
import { createZodConstructionReader } from './zodConstruction';

import type {
  InventoryDiagnostic,
  InventoryEdge,
  InventoryNode,
} from '../inventorySchema';
import type { SourceContext } from '../source';
import type { FunctionRecord, SourceIndex } from '../sourceIndex';
import type { EffectFunction } from './reactEffectLocals';
import type { ScopedCallback } from './reactMemoCallbacks';

type DependencyExtraction = {
  nodes: InventoryNode[];
  edges: InventoryEdge[];
  diagnostics: InventoryDiagnostic[];
};
type Call = ts.CallExpression | ts.NewExpression;

const compare = (left: string, right: string) =>
  left < right ? -1 : left > right ? 1 : 0;
const literal = (node: ts.Node | undefined) =>
  node && ts.isStringLiteralLike(node) ? node.text : undefined;
/** importの型専用specifierを除き、実行時に残るmodule依存だけを扱う。 */
const hasValueImport = (node: ts.ImportDeclaration) => {
  const clause = node.importClause;
  if (!clause) return true;
  if (clause.isTypeOnly) return false;
  if (clause.name) return true;
  const bindings = clause.namedBindings;
  return (
    !bindings ||
    ts.isNamespaceImport(bindings) ||
    bindings.elements.length === 0 ||
    bindings.elements.some((element) => !element.isTypeOnly)
  );
};
const hasValueExport = (node: ts.ExportDeclaration) =>
  !node.isTypeOnly &&
  (!node.exportClause ||
    ts.isNamespaceExport(node.exportClause) ||
    node.exportClause.elements.some((element) => !element.isTypeOnly));

/** symbolで確定できる依存を抽出し、動的呼出は診断とmodule依存を残す。 */
export const extractDependencies = (
  context: SourceContext,
  index: SourceIndex,
): DependencyExtraction => {
  const nodes = new Map<string, InventoryNode>();
  const edges = new Map<string, InventoryEdge>();
  const diagnostics = new Map<string, InventoryDiagnostic>();
  const anchor = createDiagnosticAnchors(index);
  const provenance = createDependencyProvenance(context, index);
  const trustedCalls = createTrustedCalls(context, index);
  const reactCache = createReactCacheReader(context, index, trustedCalls);
  const factoryReturns = createFactoryReturnMember(
    context,
    index,
    trustedCalls,
    reactCache,
  );
  const hrefPaths = createHrefFunctionReader(context, index, {
    allowUnion: true,
  });
  const pages = extractRoutes(context.files.map(({ path }) => path)).nodes;
  const contexts = createReactContextValues(context, index);
  const hono = createHonoRoutes(context, index);
  const localParameterCallers = createLocalParameterCallers(context);
  const programParameterCallers = createProgramParameterCallers(context, index);
  const componentPropSuppliers = createComponentPropSuppliers(
    context,
    index,
    trustedCalls,
  );
  const database = createDatabaseResolver(context, index, provenance, {
    factoryReturns,
    reactCache,
  });
  const zod = createZodConstructionReader(
    context,
    index,
    provenance,
    trustedCalls,
  );
  const memoCallbacks = createReactMemoCallbacks(context, index);
  const effectLocals = createReactEffectLocals(
    context,
    index,
    memoCallbacks.owner,
  );
  const valueTargets = createValueCallTargets(context, index);
  const invokedFunctions = new Map<string, ScopedCallback>();
  const recordEffect = (fn: EffectFunction) => {
    for (
      let scope: EffectFunction | undefined = fn;
      scope;
      scope = scope.parent
    )
      invokedFunctions.set(scope.id, scope);
  };
  const edgesInFunction = new Map<string, InventoryEdge[]>();
  const anonymousEdges = new WeakMap<ts.Node, InventoryEdge[]>();
  const addEdge = (
    from: string,
    to: string,
    kind: InventoryEdge['kind'],
    node: ts.Node,
  ) => {
    const edge = { from, to, kind, source: index.location(node) };
    edges.set(JSON.stringify(edge), edge);
    if (!ts.isCallExpression(node) && !ts.isNewExpression(node)) return;
    const callback = memoCallbacks.owner(node) ?? effectLocals.owner(node);
    if (!callback) {
      const fn = ts.findAncestor(node.parent, ts.isFunctionLike);
      if (!isNil(fn) && isNil(index.getFunction(fn))) {
        const recorded = anonymousEdges.get(fn) ?? [];
        recorded.push(edge);
        anonymousEdges.set(fn, recorded);
      }
      return;
    }
    const ownEdges = edgesInFunction.get(callback.id) ?? [];
    ownEdges.push({ ...edge, from: callback.id });
    edgesInFunction.set(callback.id, ownEdges);
  };
  const moduleId = (node: ts.Node) => {
    const generated = provenance.generatedPath(node);
    if (generated) {
      const id = `module:${generated}`;
      if (!nodes.has(id))
        nodes.set(id, {
          id,
          kind: 'module',
          source: { file: generated, line: 1, column: 1 },
          slots: [],
        });
      return id;
    }
    const id = index.moduleId(node);
    if (!id) throw new Error('抽出対象外のmoduleは依存先へ登録できません。');
    return id;
  };
  const owner = (node: ts.Node) =>
    index.enclosingFunction(node)?.id ?? moduleId(node);
  const warn = (node: ts.Node, code: string, message: string) => {
    const diagnostic: InventoryDiagnostic = {
      code,
      message,
      severity: 'warning',
      source: index.location(node),
      anchor: anchor(node, code),
    };
    diagnostics.set(JSON.stringify(diagnostic), diagnostic);
  };
  const isLocalSpecifier = (specifier: string) => {
    if (specifier.startsWith('.') || specifier.startsWith('/')) return true;
    return Object.keys(context.program.getCompilerOptions().paths ?? {}).some(
      (pattern) => {
        const [prefix = '', suffix = ''] = pattern.split('*');
        return pattern.includes('*')
          ? specifier.startsWith(prefix) && specifier.endsWith(suffix)
          : specifier === pattern;
      },
    );
  };

  const addReferenceEdges = (
    from: string,
    node: ts.Node,
    references: readonly ts.Node[],
  ) => {
    const visitReference = (child: ts.Node) => {
      if (ts.isIdentifier(child)) {
        for (const declaration of provenance.declarations(child)) {
          if (
            index.filePath(declaration) ||
            provenance.generatedPath(declaration)
          )
            addEdge(from, moduleId(declaration), 'unresolved', node);
        }
      }
      ts.forEachChild(child, visitReference);
    };
    for (const reference of references) visitReference(reference);
  };

  // 標準mapで要素の関数を直接呼ぶ場合は、そのmapを実行する関数も依存元になる。
  const mapElementOwner = (node: ts.Node) => {
    if (!ts.isCallExpression(node)) return undefined;
    const callee = unwrapExpression(node.expression);
    if (!ts.isIdentifier(callee)) return undefined;
    const parameter = trustedCalls.rawDeclaration(callee);
    if (isNil(parameter) || !ts.isParameter(parameter)) return undefined;
    const callback = parameter.parent;
    // `items.map(((item) => item()))` のように括弧で包んだcallbackも同じに扱う。
    let argument: ts.Node = callback;
    while (ts.isParenthesizedExpression(argument.parent))
      argument = argument.parent;
    if (
      !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) ||
      callback.parameters[0] !== parameter ||
      ts.findAncestor(node.parent, ts.isFunctionLike) !== callback
    )
      return undefined;
    const map = argument.parent;
    if (
      !ts.isCallExpression(map) ||
      map.arguments[0] !== argument ||
      !ts.isPropertyAccessExpression(map.expression) ||
      map.expression.name.text !== 'map' ||
      !standardMethod(context, map.expression.name, ['Array', 'ReadonlyArray'])
    )
      return undefined;
    // `items?.map` は、配列が無ければ実行しないので、null・undefinedを除いて判定する。
    const type = context.checker.getNonNullableType(
      context.checker.getTypeAtLocation(map.expression.expression),
    );
    if (!isArrayOrTupleType(context.checker, type)) return undefined;
    return index.enclosingFunction(map)?.id;
  };

  /** 動的呼出を黙って捨てず、所属moduleと解決可能な参照moduleへ接続する。 */
  const unresolved = (node: ts.Node, code: string, message: string) => {
    warn(node, code, message);
    const from = owner(node);
    addEdge(from, moduleId(node), 'unresolved', node);
    addReferenceEdges(from, node, [node]);
    const mapOwner =
      code === 'UNRESOLVED_CALL' ? mapElementOwner(node) : undefined;
    if (!isNil(mapOwner) && mapOwner !== from) {
      addEdge(mapOwner, moduleId(node), 'unresolved', node);
      addReferenceEdges(mapOwner, node, [node]);
    }
  };

  const importModule = (
    node: ts.Node,
    specifier: ts.Expression,
    kind: 'imports' | 'exports',
  ) => {
    const target = provenance.declarations(specifier).find(ts.isSourceFile);
    const asset =
      ts.isImportDeclaration(node) && !isNil(index.filePath(node))
        ? sideEffectAssetPath(node, index.filePath(node) ?? '')
        : undefined;
    if (!isNil(asset) && context.assetFiles.has(asset)) return;
    if (
      target &&
      (index.filePath(target) || provenance.generatedPath(target))
    ) {
      addEdge(moduleId(node), moduleId(target), kind, node);
    } else if (
      (target && !provenance.isExternal(target)) ||
      (!target && isLocalSpecifier(literal(specifier) ?? ''))
    ) {
      unresolved(
        node,
        'UNRESOLVED_IMPORT',
        '内部moduleの参照先を解決できません。',
      );
    }
  };

  /** 外部 API が実行する名前付き関数の calls 辺を保持する。 */
  const recordCallbackCalls = (
    call: ts.CallExpression,
    callbacks: readonly ts.Expression[],
  ) => {
    const targets: FunctionRecord[] = [];
    for (const argument of callbacks) {
      const value = unwrapExpression(argument);
      if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) continue;
      if (!ts.isIdentifier(value) || trustedCalls.isReassigned(value))
        return false;
      const target = index.resolveFunction(value);
      if (
        isNil(target) ||
        ts.isConstructorDeclaration(target.node) ||
        isNil(index.filePath(target.node)) ||
        index
          .valueSymbol(value)
          ?.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)
      )
        return false;
      targets.push(target);
    }
    for (const target of targets)
      addEdge(owner(call), target.id, 'calls', call);
    return true;
  };

  /** 全Providerを解決してから、呼出先の辺を一括して登録する。 */
  const recordContextCalls = (call: ts.CallExpression) => {
    const reading = contexts.read(call.expression);
    if (isNil(reading)) return undefined;
    const { context: entry, member, rejectsNullish } = reading;
    const values = [
      entry.defaultValue,
      ...entry.providers.map(({ value }) => value),
    ];
    const targets = new Set<string>();
    const callbacks: ScopedCallback[] = [];
    for (const [position, input] of values.entries()) {
      if (isNil(input)) return false;
      const initial = unwrapExpression(input);
      if (
        position === 0 &&
        rejectsNullish &&
        (initial.kind === ts.SyntaxKind.NullKeyword ||
          (ts.isIdentifier(initial) &&
            initial.text === 'undefined' &&
            isNil(index.valueSymbol(initial)?.valueDeclaration)))
      )
        continue;
      const selected = contexts.memberValue(input, member);
      if (isNil(selected)) return false;
      const value = unwrapExpression(selected);
      if (
        ts.isIdentifier(value) &&
        (!contexts.isRuntimeReference(value) ||
          trustedCalls.isReassigned(value))
      )
        return false;
      const symbol = ts.isIdentifier(value)
        ? index.valueSymbol(value)
        : undefined;
      const target = isNil(symbol)
        ? index.resolveFunction(value)
        : index.resolveSymbol(symbol);
      if (!isNil(target) && !ts.isConstructorDeclaration(target.node)) {
        targets.add(target.id);
        continue;
      }
      const memo = ts.isIdentifier(value) ? trustedCalls.alias(value) : value;
      const inline =
        !isNil(memo) && ts.isCallExpression(memo)
          ? inlineReactCallback(context.checker, memo)?.body
          : undefined;
      const scoped = isNil(inline)
        ? undefined
        : memoCallbacks.owner(inline.body);
      if (!isNil(scoped)) {
        callbacks.push(scoped);
        targets.add(scoped.id);
        continue;
      }
      const body = inline ?? value;
      if (!ts.isArrowFunction(body) && !ts.isFunctionExpression(body))
        return false;
      const registered = index.getFunction(body);
      if (!isNil(registered)) {
        targets.add(registered.id);
        continue;
      }
      // 無名の既定値やvalueに直接書いた関数にも呼出先を与える。
      const ownerId = owner(body.parent);
      const name = `${entry.declaration.name.getText()}:${position === 0 ? 'default' : `provider:${position}`}${isNil(member) ? '' : `:${member}`}`;
      const enclosing = index.enclosingFunction(body.parent);
      const prefix = isNil(enclosing)
        ? `function:${index.filePath(body)}#`
        : `${enclosing.id}/`;
      const callback = {
        id: `${prefix}callback:context:${encodeURIComponent(entry.id)}:${encodeURIComponent(name)}`,
        ownerId,
        name,
        body,
      };
      callbacks.push(callback);
      targets.add(callback.id);
    }
    for (const callback of callbacks)
      invokedFunctions.set(callback.id, callback);
    for (const target of targets) addEdge(owner(call), target, 'calls', call);
    return true;
  };

  /** その場で宣言されたコールバックに、既存のanchor方式で安定したIDを与える。 */
  const inlineCallback = (
    body: ts.ArrowFunction | ts.FunctionExpression,
    kind: 'parameter' | 'prop' | 'factory' | 'cache',
  ): ScopedCallback => {
    const identity = anchor(
      body,
      kind === 'parameter'
        ? 'PARAMETER_CALLBACK'
        : kind === 'prop'
          ? 'PROP_CALLBACK'
          : kind === 'cache'
            ? 'CACHE_CALLBACK'
            : 'FACTORY_CALLBACK',
    );
    const name = `callback:${kind}:${identity.syntaxHash}:${identity.occurrence}`;
    const enclosing = index.enclosingFunction(body.parent);
    const prefix = isNil(enclosing)
      ? `function:${index.filePath(body)}#`
      : `${enclosing.id}/`;
    return { id: `${prefix}${name}`, name, body, ownerId: identity.ownerId };
  };

  /** react の cache(fn) で包んだ関数の呼び出しを、包んだ関数への辺にする。 */
  const recordCachedCall = (call: Call) => {
    const wrapped = reactCache.read(call.expression)?.fn;
    if (isNil(wrapped)) return false;
    const registered = index.getFunction(wrapped);
    if (!isNil(registered)) {
      addEdge(owner(call), registered.id, 'calls', call);
      return true;
    }
    if (!ts.isArrowFunction(wrapped) && !ts.isFunctionExpression(wrapped))
      return false;
    const callback = inlineCallback(wrapped, 'cache');
    invokedFunctions.set(callback.id, callback);
    addEdge(owner(call), callback.id, 'calls', call);
    return true;
  };

  /** 全供給元を確定できた場合だけ、渡された関数への辺を登録する。 */
  const recordParameterCalls = (
    call: Call,
    declaration: ts.ParameterDeclaration | ts.BindingElement,
  ) => {
    const values = programParameterCallers.allForParameter(
      declaration,
      ts.isCallExpression(call) && !isNil(call.questionDotToken),
    );
    if (isNil(values)) return false;
    const targets = new Set<string>();
    const callbacks: ScopedCallback[] = [];
    for (const value of values) {
      if (isNil(index.filePath(value))) return false;
      if (ts.isIdentifier(value)) {
        const symbol = index.valueSymbol(value);
        if (isNil(symbol) || trustedCalls.isReassigned(value)) return false;
        const target = index.resolveSymbol(symbol);
        if (isNil(target)) return false;
        if (
          ts.isFunctionDeclaration(target.node) &&
          !isNil(target.node.name) &&
          trustedCalls.isReassigned(target.node.name)
        )
          return false;
        targets.add(target.id);
      } else {
        const registered = index.getFunction(value);
        if (!isNil(registered)) {
          targets.add(registered.id);
          continue;
        }
        const callback = inlineCallback(value, 'parameter');
        callbacks.push(callback);
        targets.add(callback.id);
      }
    }
    for (const callback of callbacks)
      invokedFunctions.set(callback.id, callback);
    for (const target of targets) addEdge(owner(call), target, 'calls', call);
    addReferenceEdges(owner(call), call, call.arguments ?? []);
    return true;
  };

  /** 全呼び出し元が Panda の生成した recipe の export を渡す引数の呼出を、生成 module への uses の辺にする。 */
  const recordGeneratedRecipeCalls = (
    call: Call,
    declaration: ts.ParameterDeclaration | ts.BindingElement,
  ) => {
    if (!ts.isCallExpression(call) || !isNil(call.questionDotToken))
      return false;
    const values =
      programParameterCallers.boundArgumentsForParameter(declaration);
    if (isNil(values) || values.length === 0) return false;
    const origins: ts.Declaration[] = [];
    for (const value of values) {
      if (!ts.isIdentifier(value)) return false;
      const declarations = provenance.declarations(value);
      if (
        declarations.length === 0 ||
        !declarations.every((origin) =>
          provenance
            .generatedPath(origin)
            ?.startsWith('styled-system/recipes/'),
        )
      )
        return false;
      origins.push(...declarations);
    }
    for (const origin of origins)
      addEdge(owner(call), moduleId(origin), 'uses', call);
    addReferenceEdges(owner(call), call, call.arguments);
    return true;
  };

  /** JSXの全供給元が確定したprops呼出だけ、coreのcalls辺へ結ぶ。 */
  const recordComponentPropCalls = (call: ts.CallExpression) => {
    const suppliers = componentPropSuppliers.resolve(call);
    if (isNil(suppliers)) return false;
    for (const supplier of suppliers) {
      if (supplier.kind === 'function') {
        addEdge(owner(call), supplier.record.id, 'calls', call);
        continue;
      }
      const registered = index.getFunction(supplier.body);
      if (!isNil(registered)) {
        addEdge(owner(call), registered.id, 'calls', call);
        continue;
      }
      const callback =
        memoCallbacks.owner(supplier.body.body) ??
        inlineCallback(supplier.body, 'prop');
      invokedFunctions.set(callback.id, callback);
      addEdge(owner(call), callback.id, 'calls', call);
    }
    return true;
  };

  /** 戻り値のメンバーの実装を、その関数へのcalls辺として記録する。 */
  const recordFactoryMemberCall = (call: ts.CallExpression) => {
    const returned = factoryReturns.read(call.expression);
    if (isNil(returned)) return false;
    let value = unwrapExpression(returned.expression);
    const seen = new Set<ts.Expression>();
    while (ts.isIdentifier(value)) {
      if (seen.has(value)) return false;
      seen.add(value);
      const symbol = index.valueSymbol(value);
      if (
        isNil(symbol) ||
        typeOnlyAlias(context.checker, symbol) ||
        isProgramValueWritten(context, symbol)
      )
        return false;
      const target = index.resolveSymbol(symbol);
      if (!isNil(target) && !ts.isConstructorDeclaration(target.node)) {
        if (ts.isFunctionDeclaration(target.node) && !isNil(target.node.name)) {
          const declaration = index.valueSymbol(target.node.name);
          if (
            !isNil(declaration) &&
            isProgramValueWritten(context, declaration)
          )
            return false;
        }
        addEdge(owner(call), target.id, 'calls', call);
        return true;
      }
      const alias = trustedCalls.alias(value);
      if (isNil(alias)) return false;
      value = unwrapExpression(alias);
    }
    const body = ts.isCallExpression(value)
      ? inlineReactCallback(context.checker, value)?.body
      : value;
    if (
      isNil(body) ||
      (!ts.isArrowFunction(body) && !ts.isFunctionExpression(body))
    )
      return false;
    const registered = index.getFunction(body);
    if (!isNil(registered)) {
      addEdge(owner(call), registered.id, 'calls', call);
      return true;
    }
    const callback =
      memoCallbacks.owner(body.body) ?? inlineCallback(body, 'factory');
    invokedFunctions.set(callback.id, callback);
    addEdge(owner(call), callback.id, 'calls', call);
    return true;
  };

  /** const objectのメソッド・`.bind`・動的importの分割代入・返した関数への辺を記録する。 */
  const recordValueCall = (call: ts.CallExpression) => {
    // `.bind` は関数を作るだけなので、束ねた元の関数を使う辺にする。
    const bound = valueTargets.boundFunction(call);
    if (!isNil(bound)) {
      addEdge(owner(call), bound.id, 'uses', call);
      addReferenceEdges(owner(call), call, call.arguments);
      return true;
    }
    const target = valueTargets.callTarget(call);
    if (isNil(target)) return false;
    if (target.kind === 'function') {
      addEdge(owner(call), target.record.id, 'calls', call);
      return true;
    }
    const callback =
      memoCallbacks.owner(target.body.body) ??
      inlineCallback(target.body, 'factory');
    invokedFunctions.set(callback.id, callback);
    addEdge(owner(call), callback.id, 'calls', call);
    return true;
  };

  /** Hono の登録は処理への辺、`hono/client` の呼び出しは登録した入口への辺にする。 */
  const recordHonoCall = (call: ts.CallExpression) => {
    const registration = hono.readAppCall(call);
    if (!isNil(registration)) {
      const { route } = registration;
      if (!isNil(route)) {
        if ('body' in route.handler)
          invokedFunctions.set(route.handler.id, route.handler);
        addEdge(owner(call), route.handler.id, 'calls', call);
      }
      // 前に挟む処理（.use など）も、名前で渡した関数は登録した側から呼ばれる。
      for (const argument of call.arguments) {
        const target = index.resolveFunction(argument);
        if (!isNil(target) && target.id !== route?.handler.id)
          addEdge(owner(call), target.id, 'calls', call);
      }
      return true;
    }
    const client = hono.readClientCall(call);
    if (isNil(client)) return false;
    if (isNil(client.route))
      unresolved(
        call,
        'UNRESOLVED_CALL',
        'hono/client の呼び出しに当たる登録がありません。',
      );
    else
      for (const target of honoTargetIds(client.route))
        addEdge(owner(call), target, 'uses', call);
    return true;
  };

  const inspectCall = (call: Call) => {
    if (call.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const specifier = call.arguments?.[0];
      if (specifier && literal(specifier) !== undefined) {
        importModule(call, specifier, 'imports');
      } else {
        unresolved(
          call,
          'UNRESOLVED_IMPORT',
          '動的importの参照先を確定できません。',
        );
      }
      return;
    }
    if (ts.isCallExpression(call) && recordHonoCall(call)) return;
    const declarationAtCall =
      ts.isCallExpression(call) && ts.isIdentifier(call.expression)
        ? trustedCalls.rawDeclaration(call.expression)
        : undefined;
    // コールバックの本文は呼び出し元で調べ、コールバックに渡す値の参照はここで記録する。
    if (
      !isNil(declarationAtCall) &&
      ts.isParameter(declarationAtCall) &&
      !isNil(localParameterCallers.allForParameter(declarationAtCall))
    ) {
      if (call.arguments?.length)
        addReferenceEdges(owner(call), call, call.arguments);
      return;
    }
    if (
      !isNil(declarationAtCall) &&
      (ts.isParameter(declarationAtCall) ||
        ts.isBindingElement(declarationAtCall)) &&
      (recordParameterCalls(call, declarationAtCall) ||
        recordGeneratedRecipeCalls(call, declarationAtCall))
    )
      return;
    if (ts.isCallExpression(call)) {
      const resolved = recordContextCalls(call);
      if (!isNil(resolved)) {
        if (!resolved)
          unresolved(
            call,
            'UNRESOLVED_CALL',
            '呼出先の実装を単一の関数へ解決できません。',
          );
        return;
      }
    }
    const hookValue =
      ts.isCallExpression(call) &&
      isNil(call.questionDotToken) &&
      !isNil(declarationAtCall) &&
      ts.isBindingElement(declarationAtCall)
        ? index.hookReturnValue(declarationAtCall)
        : undefined;
    const memo = ts.isCallExpression(call)
      ? memoCallbacks.target(call, hookValue)
      : undefined;
    if (memo) {
      invokedFunctions.set(memo.id, memo);
      addEdge(owner(call), memo.id, 'calls', call);
      return;
    }
    const effect = ts.isCallExpression(call)
      ? effectLocals.target(call)
      : undefined;
    if (effect) {
      recordEffect(effect.caller);
      recordEffect(effect.callee);
      addEdge(effect.caller.id, effect.callee.id, 'calls', call);
      return;
    }
    const hookTarget = () => {
      if (isNil(hookValue)) return undefined;
      if (!ts.isIdentifier(hookValue)) return index.getFunction(hookValue);
      const symbol = index.valueSymbol(hookValue);
      return isNil(symbol) ? undefined : index.resolveSymbol(symbol);
    };
    const target = index.resolveFunction(call.expression) ?? hookTarget();
    // href の値から得た route への辺と、関数自体の calls 辺を保持する。
    const hrefArgument =
      ts.isCallExpression(call) &&
      trustedCalls.callKind(call.expression) === 'navigation'
        ? call.arguments[0]
        : undefined;
    const paths = ts.isCallExpression(call)
      ? hrefPaths(hrefArgument ?? call)
      : undefined;
    const routeTargets = isNil(paths)
      ? undefined
      : matchHrefRoutes(paths, pages);
    if (!isNil(routeTargets)) {
      for (const route of routeTargets)
        addEdge(owner(call), route, 'uses', call);
    }
    if (target) {
      addEdge(owner(call), target.id, 'calls', call);
      return;
    }
    if (!isNil(routeTargets)) return;
    if (ts.isCallExpression(call) && recordValueCall(call)) return;
    if (recordCachedCall(call)) return;
    if (ts.isCallExpression(call)) {
      if (recordFactoryMemberCall(call)) return;
      const factory =
        readRhfInvocation(call, trustedCalls) ??
        readRhfFactory(call, trustedCalls);
      if (!isNil(factory)) {
        if (!recordCallbackCalls(call, factory.arguments))
          unresolved(
            call,
            'UNRESOLVED_CALL',
            '呼出先の実装を単一の関数へ解決できません。',
          );
        return;
      }
      const callback = call.arguments[0];
      if (
        timerKind(context, call) === 'schedule' &&
        !isNil(callback) &&
        recordCallbackCalls(call, [callback])
      )
        return;
    }
    const connection = database.resolve(call);
    if (connection) {
      const { kind } = connection;
      if (!connection.hasKnownClient) {
        unresolved(
          call,
          'UNRESOLVED_CALL',
          'Supabase型の呼出ですがclientの実装由来を確定できません。',
        );
        return;
      }
      if (!connection.hasPublicSchema) {
        unresolved(
          call,
          'UNRESOLVED_DB_SCHEMA',
          'public以外または動的なschemaのDB依存は未対応です。',
        );
        return;
      }
      const name = literal(call.arguments?.[0]);
      if (name === undefined) {
        unresolved(
          call,
          'UNRESOLVED_DB_TARGET',
          'Supabaseのtable/RPC名がliteralではないため依存先を確定できません。',
        );
      } else {
        const id = `${kind}:${name}`;
        if (!nodes.has(id))
          nodes.set(id, {
            id,
            kind,
            symbol: name,
            source: index.location(call),
            slots: [],
          });
        addEdge(owner(call), id, 'uses', call);
      }
      return;
    }

    const declaration = context.checker.getResolvedSignature(call)?.declaration;
    if (declaration) {
      const targetConstructor = ts.isNewExpression(call)
        ? index.getFunction(declaration)
        : undefined;
      if (targetConstructor) {
        addEdge(owner(call), targetConstructor.id, 'calls', call);
        return;
      }
    }
    if (database.isKnownQueryBuilder(call)) return;
    if (ts.isCallExpression(call)) {
      const targets = zod.read(call);
      if (!isNil(targets)) {
        for (const target of targets)
          addEdge(owner(call), target.id, 'calls', call);
        return;
      }
      // 検証は保存されたcallbackを実行するため、外部実装の由来だけでは証明できない。
      if (zod.isValidation(call)) {
        unresolved(
          call,
          'UNRESOLVED_CALL',
          '呼出先の実装を単一の関数へ解決できません。',
        );
        return;
      }
    }
    if (provenance.externalImplementation(call.expression)) {
      const reference = ts.isPropertyAccessExpression(call.expression)
        ? call.expression.name
        : call.expression;
      for (const origin of [
        ...(declaration ? [declaration] : []),
        ...provenance.declarations(reference),
      ]) {
        if (provenance.generatedPath(origin))
          addEdge(owner(call), moduleId(origin), 'uses', call);
      }
      return;
    }
    if (ts.isCallExpression(call) && trustedCalls.trustedKind(call)) return;
    if (ts.isCallExpression(call) && recordComponentPropCalls(call)) return;
    unresolved(
      call,
      'UNRESOLVED_CALL',
      '呼出先の実装を単一の関数へ解決できません。',
    );
  };

  for (const file of context.files) {
    const id = moduleId(file.sourceFile);
    nodes.set(id, {
      id,
      kind: 'module',
      source: index.location(file.sourceFile),
      slots: [],
    });
  }
  for (const fn of index.functions) {
    nodes.set(fn.id, {
      id: fn.id,
      kind: 'function',
      symbol: fn.name,
      source: fn.source,
      slots: [],
    });
    addEdge(moduleId(fn.node), fn.id, 'contains', fn.node);
    const enclosing = index.enclosingFunction(fn.node.parent);
    if (enclosing) addEdge(enclosing.id, fn.id, 'contains', fn.node);
  }

  for (const file of [...context.files].sort((a, b) =>
    compare(a.path, b.path),
  )) {
    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && hasValueImport(node)) {
        importModule(node, node.moduleSpecifier, 'imports');
      } else if (
        ts.isImportEqualsDeclaration(node) &&
        !node.isTypeOnly &&
        ts.isExternalModuleReference(node.moduleReference) &&
        node.moduleReference.expression
      ) {
        importModule(node, node.moduleReference.expression, 'imports');
      } else if (ts.isExportDeclaration(node) && hasValueExport(node)) {
        if (node.moduleSpecifier)
          importModule(node, node.moduleSpecifier, 'exports');
        else if (node.exportClause && ts.isNamedExports(node.exportClause)) {
          for (const element of node.exportClause.elements) {
            if (element.isTypeOnly) continue;
            const target = index.resolveFunction(element.name);
            if (target) addEdge(moduleId(node), target.id, 'exports', element);
          }
        }
      } else if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
        inspectCall(node);
      }
      ts.forEachChild(node, visit);
    };
    visit(file.sourceFile);
  }
  for (const callback of invokedFunctions.values()) {
    nodes.set(callback.id, {
      id: callback.id,
      kind: 'function',
      symbol: callback.name,
      source: index.location(callback.body),
      slots: [],
    });
    addEdge(moduleId(callback.body), callback.id, 'contains', callback.body);
    addEdge(callback.ownerId, callback.id, 'contains', callback.body);
    // 既存の所属からの依存を保持しつつ、実際に呼ばれたコールバックにも結ぶ。
    for (const edge of [
      ...(edgesInFunction.get(callback.id) ?? []),
      ...(anonymousEdges.get(callback.body) ?? []).map((edge) => ({
        ...edge,
        from: callback.id,
      })),
    ])
      edges.set(JSON.stringify(edge), edge);
  }
  return {
    nodes: [...nodes.values()].sort((a, b) => compare(a.id, b.id)),
    edges: [...edges.values()].sort((a, b) =>
      compare(JSON.stringify(a), JSON.stringify(b)),
    ),
    diagnostics: [...diagnostics.values()].sort((a, b) =>
      compare(JSON.stringify(a), JSON.stringify(b)),
    ),
  };
};

export type { DependencyExtraction };
