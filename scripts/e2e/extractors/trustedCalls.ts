import { isNil } from 'ramda';
import ts from 'typescript';

import { createCloudflareBindings } from './cloudflareBindings';
import {
  createDependencyProvenance,
  returnExpressions,
  unwrapExpression,
} from './dependencyProvenance';
import { isHonoDeclaration } from './honoRoutes';
import { isAssignment, isWritten } from './writeTargets';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';

export const MAX_ALIAS_DEPTH = 24;

const sole = <T>(values: readonly T[] | undefined) =>
  values?.length === 1 ? values[0] : undefined;

const constValue = (node: ts.Node | undefined) =>
  !isNil(node) &&
  ts.isVariableDeclaration(node) &&
  ts.isVariableDeclarationList(node.parent) &&
  (node.parent.flags & ts.NodeFlags.Const) !== 0
    ? node.initializer
    : undefined;

const staticName = (name: ts.Node | undefined) =>
  !isNil(name) && (ts.isIdentifier(name) || ts.isStringLiteral(name))
    ? name.text
    : undefined;

const propertyName = (value: ts.Expression) =>
  ts.isPropertyAccessExpression(value)
    ? value.name.text
    : ts.isElementAccessExpression(value) &&
        ts.isStringLiteralLike(value.argumentExpression)
      ? value.argumentExpression.text
      : undefined;

/** next の型（next/navigation・next/server など）がある場所。 */
const NEXT_PACKAGE = /\/node_modules\/next\//u;

const packages = {
  react: /\/node_modules\/(@types\/)?react\//u,
  nuqs: /\/node_modules\/nuqs\//u,
  jotai: /\/node_modules\/jotai\//u,
  ulid: /\/node_modules\/ulid\//u,
  'react-hook-form': /\/node_modules\/react-hook-form\//u,
  'next/navigation': NEXT_PACKAGE,
  'ts-pattern': /\/node_modules\/ts-pattern\//u,
  '@opennextjs/cloudflare': /\/node_modules\/@opennextjs\/cloudflare\//u,
  '@tanstack/react-query':
    /\/node_modules\/@tanstack\/(?:react-query|query-core)\//u,
  'hono/client': /\/node_modules\/hono\//u,
  '@logtape/logtape': /\/node_modules\/@logtape\/logtape\//u,
  ramda: /\/node_modules\/(?:ramda|@types\/ramda|types-ramda)\//u,
  '@dnd-kit/react/sortable': /\/node_modules\/@dnd-kit\/(?:react|dom)\//u,
  '@supabase/ssr': /\/node_modules\/@supabase\/ssr\//u,
};

/** Hono の処理が受け取る要求・応答・例外と、hono/client が返す応答の型。 */
const HONO_REQUEST_TYPES = [
  'Context',
  'HonoRequest',
  'HTTPException',
  'ClientResponse',
];

/** 外部の認証の画面へ移る auth-js の関数 */
const OAUTH_STARTERS = ['signInWithOAuth', 'linkIdentity'];
const REACT_STATE_HOOKS = ['useState', 'useOptimistic'];
const NUQS_STATE_HOOKS = ['useQueryState', 'useQueryStates'];
const EVENT_METHODS = ['preventDefault', 'stopPropagation'];
const FOCUS_METHODS = ['focus', 'blur'];
const DOM_ELEMENTS = ['HTMLElement', 'SVGElement'];
const DOM_FOCUS_OWNERS = [...DOM_ELEMENTS, 'HTMLOrSVGElement'];

/** その場に書いた関数が、値の中にあるか。 */
const containsFunction = (node: ts.Node): boolean =>
  ts.isFunctionLike(node) || ts.forEachChild(node, containsFunction) === true;

/** ログの準備と出力。画面の操作の行き先を持たない。 */
const LOGGER_EXPORTS = [
  'configure',
  'getAnsiColorFormatter',
  'getConsoleSink',
  'getLogger',
];
/** 値を確かめるだけで、操作の到達先を持たない ramda の関数。 */
const RAMDA_PREDICATES = ['isNil', 'isNotNil', 'isEmpty'];
/**
 * フォームのメソッドを返す react-hook-form の hook。useFormContext は、FormProvider に
 * 渡した useForm の戻り値をそのまま返す。
 */
const RHF_FORM_HOOKS = ['useForm', 'useFormContext'];
/** 入力欄に渡す属性の object を返す react-hook-form のメソッド。 */
const RHF_REGISTER_METHODS = ['register'];
/**
 * フォームの値・エラーの状態を変えるだけの react-hook-form のメソッド。
 * 送信処理を走らせる handleSubmit は別に扱う。
 */
const RHF_STATE_METHODS = [
  'register',
  'reset',
  'resetField',
  'setError',
  'clearErrors',
  'setValue',
];
/** 並びの値を変えるだけの、useFieldArray のメソッド。 */
const RHF_FIELD_ARRAY_METHODS = [
  'append',
  'insert',
  'move',
  'prepend',
  'remove',
  'replace',
  'swap',
  'update',
];
/**
 * 呼んでもその値の中で完結し、操作の到達先を持たない標準ライブラリの型。
 * DOM の要素・location・history のように、ほかの操作や遷移を起こしうる型は含めない。
 */
const PURE_LIBRARY_TYPES = [
  'Array',
  'ReadonlyArray',
  'BooleanConstructor',
  'Date',
  'DateConstructor',
  'ErrorConstructor',
  'FormData',
  'Math',
  'PromiseConstructor',
  'ReadonlySet',
  'Set',
  'SetConstructor',
  'String',
  'URL',
];

/** 作成しても操作の到達先（Action・遷移）を持たない TanStack Query のクラス。 */
const QUERY_CLASSES = ['QueryClient', 'QueryCache'];
/**
 * 到達先を持たない QueryClient のメソッド。無効化は表示中の取得をやり直すだけ、破棄は消すだけで、
 * 取得処理を直接呼ぶ fetchQuery などは queryFn を走らせうるので含めない。
 */
const QUERY_CACHE_METHODS = [
  'invalidateQueries',
  'cancelQueries',
  'removeQueries',
];
/** 画面に出している取得を表す TanStack Query の hook。 */
const QUERY_HOOKS = ['useQuery', 'useInfiniteQuery'];
/** hook が返す、表示中の取得をやり直す・続けるだけの関数。無効化と同じく到達先を持たない。 */
const QUERY_HOOK_FETCHES = ['refetch', 'fetchNextPage'];
const MATCH_METHODS = ['with', 'when', 'otherwise', 'exhaustive', 'run'];
const BODY_METHODS = ['arrayBuffer', 'blob', 'formData', 'json', 'text'];
const COOKIE_METHODS = [
  'get',
  'getAll',
  'has',
  'set',
  'delete',
  'clear',
  'toString',
];
const R2_METHODS = [
  'put',
  'get',
  'delete',
  'head',
  'list',
  'createMultipartUpload',
  'resumeMultipartUpload',
];
const DOM_READ_METHODS = [
  'getElementById',
  'querySelector',
  'querySelectorAll',
  'getAttribute',
  'hasAttribute',
  'getBoundingClientRect',
  'getComputedStyle',
  'closest',
  'matches',
  'contains',
];
const DOM_FOCUS_METHODS = [
  ...FOCUS_METHODS,
  'scrollIntoView',
  'scrollTo',
  'scrollBy',
];
const DOM_METHOD_OWNERS = [
  'Document',
  'DocumentFragment',
  'NonElementParentNode',
  'ParentNode',
  'Node',
  'Element',
  'HTMLElement',
  'SVGElement',
  'HTMLOrSVGElement',
  'Window',
];
const WORKERS_TYPES = /\/node_modules\/@cloudflare\/workers-types\//u;
/** auth-js の型がある場所。 */
export const AUTH_JS = /\/node_modules\/@supabase\/auth-js\//u;
// 標準 lib の Storage の読み書きは、本人のブラウザーの中だけの状態。clear は使っていないので含めない。
const STORAGE_METHODS = ['setItem', 'getItem', 'removeItem', 'key'];
const STORAGE_RECEIVERS = ['sessionStorage', 'localStorage'];
/** ブラウザのプッシュ通知の登録。標準 lib の interface ごとの、受け手をたどってよいメソッド。 */
const PUSH_METHODS: Readonly<Record<string, string>> = {
  getRegistration: 'ServiceWorkerContainer',
  register: 'ServiceWorkerContainer',
  getSubscription: 'PushManager',
  subscribe: 'PushManager',
  toJSON: 'PushSubscription',
  unsubscribe: 'PushSubscription',
};
const PUSH_PROPERTIES = ['serviceWorker', 'ready', 'pushManager'];
const NEXT_LINK_TYPES =
  /\/node_modules\/next\/dist\/client\/(?:app-dir\/)?link\.d\.ts$/u;

/** 標準 lib のタイマー宣言を確認する。Node のグローバル型との併合も許す。 */
export const timerKind = (context: SourceContext, call: ts.CallExpression) => {
  const value = unwrapExpression(call.expression);
  if (ts.isOptionalChain(call) || call.arguments.some(ts.isSpreadElement))
    return undefined;
  const isDefault = (node: ts.Node) =>
    context.program.isSourceFileDefaultLibrary(node.getSourceFile());
  if (!ts.isIdentifier(value)) {
    if (
      !ts.isPropertyAccessExpression(value) ||
      !ts.isIdentifier(value.expression) ||
      value.expression.text !== 'window'
    )
      return undefined;
    const receiver = context.checker.getSymbolAtLocation(value.expression);
    if (
      !receiver?.declarations?.length ||
      !receiver.declarations.every(isDefault)
    )
      return undefined;
  }
  const name = ts.isIdentifier(value) ? value.text : propertyName(value);
  if (
    isNil(name) ||
    !['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'].includes(
      name,
    )
  )
    return undefined;
  const symbol = context.checker.getSymbolAtLocation(
    ts.isPropertyAccessExpression(value) ? value.name : value,
  );
  const origins = symbol?.declarations ?? [];
  if (
    !origins.some(isDefault) ||
    !origins.every(
      (node) =>
        isDefault(node) ||
        /\/node_modules\/(?:@types\/node\/(?:web-globals\/)?timers|@cloudflare\/workers-types\/(?:\d{4}-\d{2}-\d{2}\/|experimental\/)?index)\.d\.ts$/u.test(
          node.getSourceFile().fileName.replaceAll('\\', '/'),
        ),
    )
  )
    return undefined;
  return name === 'setTimeout' || name === 'setInterval' ? 'schedule' : 'clear';
};

/** 正規の import と実宣言に基づき、確かめる必要のない呼び出しを判定する。 */
export const createTrustedCalls = (
  context: SourceContext,
  index: SourceIndex,
  { surface = false } = {},
) => {
  const { checker, program } = context;
  const { declarations } = createDependencyProvenance(context, index);
  const rawDeclaration = (node: ts.Node) =>
    sole(index.valueSymbol(node)?.declarations);
  const alias = (value: ts.Expression) =>
    ts.isIdentifier(value) ? constValue(rawDeclaration(value)) : undefined;
  const followAliases = (input: ts.Expression) => {
    const seen = new Set<ts.Node>();
    let value = unwrapExpression(input);
    for (let depth = 0; depth < MAX_ALIAS_DEPTH; depth++) {
      if (seen.has(value)) return undefined;
      seen.add(value);
      const next = alias(value);
      if (isNil(next)) return value;
      value = unwrapExpression(next);
    }
    return undefined;
  };
  const writes = new WeakMap<
    ts.SourceFile,
    { receiver: ts.Expression; name: string | undefined }[]
  >();
  const hasPropertyWrite = (receiver: ts.Expression, name: string) => {
    const source = receiver.getSourceFile();
    let known = writes.get(source);
    if (isNil(known)) {
      known = [];
      const record = known;
      const visit = (node: ts.Node) => {
        const written =
          ts.isBinaryExpression(node) && isAssignment(node)
            ? node.left
            : ts.isDeleteExpression(node)
              ? node.expression
              : undefined;
        if (ts.isCallExpression(node)) {
          for (const argument of node.arguments) {
            if (!ts.isSpreadElement(argument))
              record.push({ receiver: argument, name: undefined });
          }
        }
        if (!isNil(written)) {
          const target = unwrapExpression(written);
          if (ts.isPropertyAccessExpression(target))
            record.push({
              receiver: target.expression,
              name: target.name.text,
            });
          if (ts.isElementAccessExpression(target))
            record.push({
              receiver: target.expression,
              name: ts.isStringLiteralLike(target.argumentExpression)
                ? target.argumentExpression.text
                : undefined,
            });
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
      writes.set(source, known);
    }
    const identity = (value: ts.Expression) => {
      const origin = followAliases(value);
      return !isNil(origin) && ts.isIdentifier(origin)
        ? checker.getSymbolAtLocation(origin)
        : origin;
    };
    const target = identity(receiver);
    return (
      !isNil(target) &&
      known.some(
        (write) =>
          (isNil(write.name) || write.name === name) &&
          identity(write.receiver) === target,
      )
    );
  };
  const isReassigned = (value: ts.Expression) => {
    const reference = index.valueSymbol(value);
    if (isNil(reference)) return false;
    const symbol =
      (reference.flags & ts.SymbolFlags.Alias) !== 0
        ? checker.getAliasedSymbol(reference)
        : reference;
    const source =
      symbol.declarations?.[0]?.getSourceFile() ?? value.getSourceFile();
    const writesSymbol = (target: ts.Expression): boolean => {
      const node = unwrapExpression(target);
      if (ts.isIdentifier(node))
        return checker.getSymbolAtLocation(node) === symbol;
      if (ts.isObjectLiteralExpression(node))
        return node.properties.some((property) => {
          if (ts.isShorthandPropertyAssignment(property))
            return (
              checker.getShorthandAssignmentValueSymbol(property) === symbol
            );
          if (ts.isPropertyAssignment(property))
            return writesSymbol(property.initializer);
          return (
            ts.isSpreadAssignment(property) && writesSymbol(property.expression)
          );
        });
      if (ts.isArrayLiteralExpression(node))
        return node.elements.some((element) =>
          writesSymbol(
            ts.isSpreadElement(element) ? element.expression : element,
          ),
        );
      return (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        writesSymbol(node.left)
      );
    };
    let changed = false;
    const visit = (node: ts.Node) => {
      if (changed) return;
      if (
        (ts.isBinaryExpression(node) &&
          isAssignment(node) &&
          writesSymbol(node.left)) ||
        (ts.isPrefixUnaryExpression(node) &&
          [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(
            node.operator,
          ) &&
          ts.isIdentifier(node.operand) &&
          checker.getSymbolAtLocation(node.operand) === symbol) ||
        (ts.isPostfixUnaryExpression(node) &&
          ts.isIdentifier(node.operand) &&
          checker.getSymbolAtLocation(node.operand) === symbol)
      )
        changed = true;
      else ts.forEachChild(node, visit);
    };
    visit(source);
    return changed;
  };
  const importOrigin = (value: ts.Expression) => {
    let declaration: ts.ImportDeclaration | ts.JSDocImportTag | undefined;
    let exportName: string | undefined;
    if (ts.isIdentifier(value)) {
      const binding = rawDeclaration(value);
      if (
        !isNil(binding) &&
        ts.isImportSpecifier(binding) &&
        !binding.isTypeOnly &&
        !binding.parent.parent.isTypeOnly
      ) {
        declaration = binding.parent.parent.parent;
        exportName = (binding.propertyName ?? binding.name).text;
      } else if (
        !isNil(binding) &&
        ts.isImportClause(binding) &&
        !binding.isTypeOnly
      ) {
        declaration = binding.parent;
        exportName = 'default';
      }
    } else if (
      ts.isPropertyAccessExpression(value) &&
      !value.questionDotToken &&
      ts.isIdentifier(value.expression)
    ) {
      const binding = rawDeclaration(value.expression);
      if (
        !isNil(binding) &&
        ts.isNamespaceImport(binding) &&
        !binding.parent.isTypeOnly
      ) {
        declaration = binding.parent.parent;
        exportName = value.name.text;
      }
    }
    if (
      isNil(declaration) ||
      isNil(exportName) ||
      !ts.isImportDeclaration(declaration) ||
      !ts.isStringLiteral(declaration.moduleSpecifier)
    )
      return undefined;
    const specifier = declaration.moduleSpecifier;
    const moduleSymbol = checker.getSymbolAtLocation(specifier);
    const member =
      moduleSymbol &&
      checker
        .getExportsOfModule(moduleSymbol)
        .find(({ name }) => name === exportName);
    const reference = index.valueSymbol(
      ts.isPropertyAccessExpression(value) ? value.name : value,
    );
    const unwrapSymbol = (symbol: ts.Symbol | undefined) =>
      !isNil(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0
        ? checker.getAliasedSymbol(symbol)
        : symbol;
    if (isNil(member) || unwrapSymbol(member) !== unwrapSymbol(reference))
      return undefined;
    return {
      moduleName: specifier.text,
      exportName,
      sourceFile: moduleSymbol?.declarations?.find(ts.isSourceFile),
      moduleSymbol,
    };
  };
  const isPackageExport = (
    value: ts.Expression,
    moduleName: keyof typeof packages,
    exportName: string,
  ) => {
    const origin = importOrigin(value);
    if (origin?.moduleName !== moduleName || origin.exportName !== exportName)
      return false;
    const reference = ts.isPropertyAccessExpression(value) ? value.name : value;
    const origins = declarations(reference);
    return (
      origins.length > 0 &&
      origins.every((node) =>
        packages[moduleName].test(
          node.getSourceFile().fileName.replaceAll('\\', '/'),
        ),
      )
    );
  };
  /** Reactのmemoを名前付き・namespace・default importの実宣言で照合する。 */
  const isReactMemo = (value: ts.Expression) => {
    if (isPackageExport(value, 'react', 'memo')) return true;
    if (
      !ts.isPropertyAccessExpression(value) ||
      !isNil(value.questionDotToken) ||
      value.name.text !== 'memo' ||
      !ts.isIdentifier(value.expression)
    )
      return false;
    const binding = rawDeclaration(value.expression);
    if (
      isNil(binding) ||
      !ts.isImportClause(binding) ||
      binding.isTypeOnly ||
      !ts.isStringLiteral(binding.parent.moduleSpecifier) ||
      binding.parent.moduleSpecifier.text !== 'react'
    )
      return false;
    const origins = declarations(value.name);
    return (
      origins.length > 0 &&
      origins.every((node) =>
        packages.react.test(
          node.getSourceFile().fileName.replaceAll('\\', '/'),
        ),
      )
    );
  };
  const callsPackageExport = (
    value: ts.Expression,
    moduleName: keyof typeof packages,
    exportName: string,
  ) => {
    const initialized = followAliases(value);
    if (
      isNil(initialized) ||
      !ts.isCallExpression(initialized) ||
      initialized.questionDotToken ||
      initialized.arguments.some(ts.isSpreadElement)
    )
      return false;
    const callee = followAliases(initialized.expression);
    return !isNil(callee) && isPackageExport(callee, moduleName, exportName);
  };
  const bindingInfo = (value: ts.Expression) => {
    if (!ts.isIdentifier(value)) return undefined;
    const binding = rawDeclaration(value);
    if (
      isNil(binding) ||
      !ts.isBindingElement(binding) ||
      binding.dotDotDotToken ||
      binding.initializer
    )
      return undefined;
    const initialized = constValue(binding.parent.parent);
    return isNil(initialized) ? undefined : { binding, initialized };
  };
  const tupleSetter = (value: ts.Expression) => {
    const info = bindingInfo(value);
    if (isNil(info)) return undefined;
    const pattern = info.binding.parent;
    return ts.isArrayBindingPattern(pattern) &&
      pattern.elements[1] === info.binding
      ? info.initialized
      : undefined;
  };
  const isStateHook = (value: ts.Expression) =>
    REACT_STATE_HOOKS.some((name) => isPackageExport(value, 'react', name));
  const isStateSetter = (value: ts.Expression) => {
    const initialized = tupleSetter(value);
    return (
      !isNil(initialized) &&
      (REACT_STATE_HOOKS.some((name) =>
        callsPackageExport(initialized, 'react', name),
      ) ||
        NUQS_STATE_HOOKS.some((name) =>
          callsPackageExport(initialized, 'nuqs', name),
        ))
    );
  };
  const isUseStateSetter = (value: ts.Expression) => {
    const initialized = tupleSetter(value);
    return (
      !isNil(initialized) &&
      callsPackageExport(initialized, 'react', 'useState')
    );
  };
  const isDefaultLibrary = (node: ts.Node) =>
    program.isSourceFileDefaultLibrary(node.getSourceFile());
  const reactTypesPath = (node: ts.Node) => {
    const path = node.getSourceFile().fileName.replaceAll('\\', '/');
    const match = packages.react.exec(path);
    return isNil(match) || isNil(match[1])
      ? undefined
      : path.slice(match.index + match[0].length);
  };
  const isInterfaceMethod = (node: ts.Declaration, owners: readonly string[]) =>
    ts.isMethodSignature(node) &&
    ts.isInterfaceDeclaration(node.parent) &&
    owners.includes(node.parent.name.text);
  const isEventCall = (call: ts.CallExpression, value: ts.Expression) => {
    if (
      !ts.isPropertyAccessExpression(value) ||
      !EVENT_METHODS.includes(value.name.text)
    )
      return false;
    const origins = declarations(value.name);
    return (
      origins.length > 0 &&
      origins.every((node) => {
        if (isInterfaceMethod(node, ['Event'])) return isDefaultLibrary(node);
        if (
          value.name.text === 'preventDefault' &&
          ts.isPropertySignature(node) &&
          ts.isTypeLiteralNode(node.parent) &&
          NEXT_LINK_TYPES.test(
            node.getSourceFile().fileName.replaceAll('\\', '/'),
          )
        )
          return isDirectCall(call) && call.arguments.length === 0;
        return (
          isInterfaceMethod(node, ['BaseSyntheticEvent']) &&
          !isNil(reactTypesPath(node))
        );
      })
    );
  };
  /** 構造が似ているだけの型を除き、標準 lib にある DOM 要素の継承をたどる。 */
  const isDomElement = (type: ts.Type): boolean => {
    const symbol = type.getSymbol();
    const origins = symbol?.declarations ?? [];
    return (
      origins.some(
        (node) => ts.isInterfaceDeclaration(node) && isDefaultLibrary(node),
      ) &&
      origins.every((node) => {
        // 標準 lib のコンストラクターと React の DOM 型の補完も併合される。
        return ts.isInterfaceDeclaration(node)
          ? isDefaultLibrary(node) || reactTypesPath(node) === 'global.d.ts'
          : ts.isVariableDeclaration(node) && isDefaultLibrary(node);
      }) &&
      (DOM_ELEMENTS.includes(symbol?.name ?? '') ||
        (type.getBaseTypes()?.some(isDomElement) ?? false))
    );
  };
  const refUses = new WeakMap<ts.VariableDeclaration, boolean>();
  /** ref 自体は current の参照と組み込み要素への取り付けにだけ使える。 */
  const hasOnlyDomRefUses = (
    binding: ts.VariableDeclaration,
    name: ts.Identifier,
  ) => {
    const cached = refUses.get(binding);
    if (!isNil(cached)) return cached;
    const symbol = checker.getSymbolAtLocation(name);
    const statement = binding.parent.parent;
    const changesOrEscapes = (node: ts.Node): true | undefined => {
      if (ts.isIdentifier(node) && node !== name && node.text === name.text) {
        const directParent = node.parent;
        const reference = ts.isShorthandPropertyAssignment(directParent)
          ? checker.getShorthandAssignmentValueSymbol(directParent)
          : ts.isExportSpecifier(directParent)
            ? checker.getExportSpecifierLocalTargetSymbol(directParent)
            : checker.getSymbolAtLocation(node);
        if (reference === symbol) {
          let value: ts.Expression = node;
          while (ts.isParenthesizedExpression(value.parent))
            value = value.parent;
          const container = value.parent;
          if (
            (ts.isPropertyAccessExpression(container) ||
              ts.isElementAccessExpression(container)) &&
            container.expression === value &&
            propertyName(container) === 'current'
          ) {
            const member = container.parent;
            const changesMethod =
              (ts.isPropertyAccessExpression(member) ||
                ts.isElementAccessExpression(member)) &&
              member.expression === container &&
              FOCUS_METHODS.includes(propertyName(member) ?? '') &&
              isWritten(member);
            return isWritten(container) || changesMethod || undefined;
          }
          const attribute = container.parent;
          if (
            !ts.isJsxExpression(container) ||
            !ts.isJsxAttribute(attribute) ||
            !ts.isIdentifier(attribute.name) ||
            attribute.name.text !== 'ref'
          )
            return true;
          const opening = attribute.parent.parent;
          return (
            (!ts.isJsxOpeningElement(opening) &&
              !ts.isJsxSelfClosingElement(opening)) ||
            !ts.isIdentifier(opening.tagName) ||
            !/^[a-z]/u.test(opening.tagName.text) ||
            undefined
          );
        }
      }
      return ts.forEachChild(node, changesOrEscapes);
    };
    const safe =
      !isNil(symbol) &&
      !(
        ts.isVariableStatement(statement) &&
        statement.modifiers?.some(
          (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
        )
      ) &&
      !changesOrEscapes(binding.getSourceFile());
    refUses.set(binding, safe);
    return safe;
  };
  const focusReceiver = (value: ts.Expression) => {
    if (
      !ts.isPropertyAccessExpression(value) &&
      !ts.isElementAccessExpression(value)
    )
      return undefined;
    if (!FOCUS_METHODS.includes(propertyName(value) ?? '')) return undefined;
    const receiver = unwrapExpression(value.expression);
    return propertyName(receiver) === 'current' ? receiver : undefined;
  };
  const isFocusCall = (value: ts.Expression, receiver: ts.Expression) => {
    if (
      !ts.isPropertyAccessExpression(value) ||
      !ts.isPropertyAccessExpression(receiver)
    )
      return false;
    const ref = unwrapExpression(receiver.expression);
    if (!ts.isIdentifier(ref)) return false;
    const binding = rawDeclaration(ref);
    if (
      isNil(binding) ||
      !ts.isVariableDeclaration(binding) ||
      !ts.isIdentifier(binding.name)
    )
      return false;
    const initializer = constValue(binding);
    if (isNil(initializer)) return false;
    const hook = unwrapExpression(initializer);
    if (
      !ts.isCallExpression(hook) ||
      hook.typeArguments?.length !== 1 ||
      !callsPackageExport(hook, 'react', 'useRef')
    )
      return false;
    const [typeArgument] = hook.typeArguments;
    if (isNil(typeArgument)) return false;
    const type = checker.getNonNullableType(
      checker.getTypeAtLocation(typeArgument),
    );
    const origins = declarations(value.name);
    return (
      (type.isUnion() ? type.types : [type]).every(isDomElement) &&
      origins.length > 0 &&
      origins.every(
        (node) =>
          isInterfaceMethod(node, DOM_FOCUS_OWNERS) && isDefaultLibrary(node),
      ) &&
      hasOnlyDomRefUses(binding, binding.name)
    );
  };
  const isPackageClassMember = (
    name: ts.MemberName,
    classNames: readonly string[],
    packagePath: RegExp,
  ) => {
    const origins = checker.getSymbolAtLocation(name)?.declarations ?? [];
    return (
      origins.length > 0 &&
      origins.every(
        (node) =>
          ts.isMethodDeclaration(node) &&
          ts.isClassDeclaration(node.parent) &&
          classNames.includes(node.parent.name?.text ?? '') &&
          packagePath.test(node.getSourceFile().fileName.replaceAll('\\', '/')),
      )
    );
  };
  const isQueryPackageMember = (name: ts.MemberName, className: string) =>
    isPackageClassMember(name, [className], packages['@tanstack/react-query']);
  /** 実宣言が TanStack Query にあり、到達先を持たないと分かっている呼出か。 */
  const isQueryCacheCall = (call: ts.CallExpression, value: ts.Expression) => {
    if (!ts.isPropertyAccessExpression(value) || value.questionDotToken)
      return false;
    const { name } = value;
    if (
      name.text === 'cancelQueries' &&
      (!isDirectCall(call) || !call.arguments.every(isNonFunctionArgument))
    )
      return false;
    if (QUERY_CACHE_METHODS.includes(name.text))
      return isQueryPackageMember(name, 'QueryClient');
    if (name.text === 'setQueriesData')
      return (
        isDirectCall(call) &&
        call.arguments.length >= 2 &&
        isQueryPackageMember(name, 'QueryClient') &&
        call.arguments.every((argument, position) =>
          position === 1
            ? isInlineOrPlainArgument(argument)
            : isNonFunctionArgument(argument),
        )
      );
    const receiver = unwrapExpression(value.expression);
    return (
      name.text === 'isServer' &&
      ts.isIdentifier(receiver) &&
      isPackageExport(
        receiver,
        '@tanstack/react-query',
        'environmentManager',
      ) &&
      !hasPropertyWrite(receiver, name.text)
    );
  };
  /** TanStack Query の hook の戻り値から分割代入した、表示中の取得をやり直す・続ける呼出か。 */
  const isQueryHookFetch = (call: ts.CallExpression, value: ts.Expression) => {
    const info = bindingInfo(value);
    if (isNil(info) || !ts.isObjectBindingPattern(info.binding.parent))
      return false;
    const name = staticName(info.binding.propertyName ?? info.binding.name);
    return (
      !isNil(name) &&
      QUERY_HOOK_FETCHES.includes(name) &&
      isDirectCall(call) &&
      call.arguments.every(isNonFunctionArgument) &&
      QUERY_HOOKS.some((hook) =>
        callsPackageExport(info.initialized, '@tanstack/react-query', hook),
      )
    );
  };
  /** 作成しても到達先を持たない TanStack Query のクラスの new か。 */
  const isQueryConstruction = (node: ts.NewExpression) => {
    const value = followAliases(node.expression);
    return (
      !isNil(value) &&
      QUERY_CLASSES.some((name) =>
        isPackageExport(value, '@tanstack/react-query', name),
      )
    );
  };
  /** 実際に選ばれた宣言が、標準ライブラリの許可した型のものか。 */
  const isPureLibrarySignature = (
    node: ts.CallExpression | ts.NewExpression,
  ) => {
    const declaration = checker.getResolvedSignature(node)?.declaration;
    if (
      isNil(declaration) ||
      ts.isJSDocSignature(declaration) ||
      !program.isSourceFileDefaultLibrary(declaration.getSourceFile())
    )
      return false;
    const owner = declaration.parent;
    if (ts.isInterfaceDeclaration(owner))
      return PURE_LIBRARY_TYPES.includes(owner.name.text);
    // lib.dom の FormData のように、var の型に直接書いた構築シグネチャ
    return (
      ts.isConstructSignatureDeclaration(declaration) &&
      ts.isTypeLiteralNode(owner) &&
      ts.isVariableDeclaration(owner.parent) &&
      ts.isIdentifier(owner.parent.name) &&
      PURE_LIBRARY_TYPES.includes(owner.parent.name.text)
    );
  };
  /** 引数の関数判定を共通化し、従来の呼出ごとの許可範囲を保つ。 */
  const argumentCheck =
    ({
      strict = false,
      inline = 'none',
    }: {
      strict?: boolean;
      inline?: 'none' | 'direct' | 'wrapped';
    } = {}) =>
    (argument: ts.Expression) => {
      if (ts.isSpreadElement(argument)) return false;
      const value =
        inline === 'wrapped' || strict ? unwrapExpression(argument) : argument;
      const callback = inline === 'wrapped' ? value : argument;
      if (
        inline !== 'none' &&
        (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))
      )
        return true;
      const type = checker.getTypeAtLocation(argument);
      return strict
        ? !isCallable(type) && !isCallable(checker.getTypeAtLocation(value))
        : type.getCallSignatures().length === 0;
    };
  const isPlainArgument = argumentCheck();
  const isNonFunctionArgument = argumentCheck({ strict: true });
  const isInlineOrPlainArgument = argumentCheck({
    strict: true,
    inline: 'direct',
  });
  const isPureArgument = argumentCheck({ inline: 'direct' });
  const isStateArgument = argumentCheck({ strict: true, inline: 'wrapped' });
  const isDirectCall = (call: ts.CallExpression) =>
    !ts.isOptionalChain(call) &&
    !ts.isOptionalChain(unwrapExpression(call.expression)) &&
    !call.arguments.some(ts.isSpreadElement);
  const isCloudflareContextCall = (
    call: ts.CallExpression,
    tracingWrite = false,
  ) => {
    if (!tracingWrite && (call.arguments.length !== 0 || !isDirectCall(call)))
      return false;
    const value = tracingWrite
      ? followAliases(call.expression)
      : unwrapExpression(call.expression);
    return (
      !isNil(value) &&
      isPackageExport(value, '@opennextjs/cloudflare', 'getCloudflareContext')
    );
  };
  /** 根の match と鎖の各メソッドの宣言を確認する。 */
  const isPatternCall = (call: ts.CallExpression): boolean => {
    if (!isDirectCall(call)) return false;
    const value = unwrapExpression(call.expression);
    if (isPackageExport(value, 'ts-pattern', 'match'))
      return call.arguments.every(isInlineOrPlainArgument);
    if (
      !ts.isPropertyAccessExpression(value) ||
      !MATCH_METHODS.includes(value.name.text)
    )
      return false;
    const origins = declarations(value.name);
    const receiver = unwrapExpression(value.expression);
    return (
      origins.length > 0 &&
      origins.every((node) =>
        packages['ts-pattern'].test(
          node.getSourceFile().fileName.replaceAll('\\', '/'),
        ),
      ) &&
      call.arguments.every(isInlineOrPlainArgument) &&
      ts.isCallExpression(receiver) &&
      isPatternCall(receiver)
    );
  };
  const isBodyCall = (call: ts.CallExpression, value: ts.Expression) => {
    if (
      !ts.isPropertyAccessExpression(value) ||
      !BODY_METHODS.includes(value.name.text)
    )
      return false;
    const declaration = checker.getResolvedSignature(call)?.declaration;
    if (isNil(declaration) || ts.isJSDocSignature(declaration)) return false;
    const isStandardBody = (node: ts.Declaration) =>
      isInterfaceMethod(node, ['Body']) && isDefaultLibrary(node);
    if (isStandardBody(declaration)) return true;
    // Workers のグローバル Body クラスが標準 Body に併合された場合も、
    // 選ばれた宣言と同じメソッドの全宣言を照合する。
    const isWorkersBody = (node: ts.Declaration) =>
      ts.isMethodDeclaration(node) &&
      ts.isClassDeclaration(node.parent) &&
      node.parent.name?.text === 'Body' &&
      WORKERS_TYPES.test(node.getSourceFile().fileName.replaceAll('\\', '/'));
    if (!isWorkersBody(declaration)) return false;
    const origins = declarations(value.name);
    return (
      origins.includes(declaration) &&
      origins.some(isStandardBody) &&
      origins.every((node) => isStandardBody(node) || isWorkersBody(node))
    );
  };
  const isNextClassMember = (
    value: ts.Expression,
    classNames: readonly string[],
  ) =>
    ts.isPropertyAccessExpression(value) &&
    isPackageClassMember(value.name, classNames, NEXT_PACKAGE);
  /** Worker が入口として公開するクラスか。呼び出した先は、その Worker の入口として別に確かめる。 */
  const isServiceClass = (node: ts.Declaration) =>
    ts.isClassDeclaration(node) &&
    (node.heritageClauses ?? []).some(({ token, types }) => {
      const base =
        token === ts.SyntaxKind.ExtendsKeyword ? sole(types) : undefined;
      const origins = isNil(base)
        ? []
        : (checker.getTypeAtLocation(base).getSymbol()?.declarations ?? []);
      return (
        origins.length > 0 &&
        origins.every(
          (origin) =>
            ts.isClassDeclaration(origin) &&
            origin.name?.text === 'WorkerEntrypoint' &&
            WORKERS_TYPES.test(
              origin.getSourceFile().fileName.replaceAll('\\', '/'),
            ),
        )
      );
    });
  const isServiceMethod = (name: ts.MemberName) => {
    const origins = checker.getSymbolAtLocation(name)?.declarations ?? [];
    return (
      origins.length > 0 &&
      origins.every(
        (node) =>
          ts.isMethodDeclaration(node) &&
          ts.isClassDeclaration(node.parent) &&
          isServiceClass(node.parent),
      )
    );
  };
  const isR2Method = (name: ts.MemberName) =>
    R2_METHODS.includes(name.text) &&
    isPackageClassMember(name, ['R2Bucket'], WORKERS_TYPES);
  /** `cloudflare:workers` の `exports`（自身の入口）か `env`（結んだもの）から直接取り出したものか。 */
  const isOwnWorkerMember = (
    input: ts.Expression,
    exportName: 'exports' | 'env',
  ) => {
    const value = unwrapExpression(input);
    if (!ts.isPropertyAccessExpression(value)) return false;
    const source = unwrapExpression(value.expression);
    const origins = ts.isIdentifier(source) ? declarations(source) : [];
    return (
      origins.length > 0 &&
      origins.every(
        (node) =>
          ts.isVariableDeclaration(node) &&
          ts.isIdentifier(node.name) &&
          node.name.text === exportName &&
          WORKERS_TYPES.test(
            node.getSourceFile().fileName.replaceAll('\\', '/'),
          ),
      )
    );
  };
  const isExternalIo = (call: ts.CallExpression, value: ts.Expression) => {
    if (!ts.isPropertyAccessExpression(value) || !isDirectCall(call))
      return false;
    if (
      isBodyCall(call, value) ||
      (COOKIE_METHODS.includes(value.name.text) &&
        isNextClassMember(value, ['RequestCookies', 'ResponseCookies']))
    )
      return call.arguments.every(isNonFunctionArgument);
    if (
      isServiceMethod(value.name) &&
      isOwnWorkerMember(value.expression, 'exports')
    )
      return call.arguments.every(isNonFunctionArgument);
    if (isR2Method(value.name) && isOwnWorkerMember(value.expression, 'env'))
      return call.arguments.every(isNonFunctionArgument);
    return (
      (isR2Method(value.name) || isServiceMethod(value.name)) &&
      call.arguments.every(isNonFunctionArgument) &&
      cloudflareBindings.isBinding(value.expression)
    );
  };
  /**
   * 選ばれた宣言と全宣言が、標準 lib の指定した interface のメソッドか。
   * window は `Window & typeof globalThis` なので、同じ名前の標準 lib のグローバル関数も許せるようにする。
   */
  const isLibraryInterfaceCall = (
    call: ts.CallExpression,
    name: ts.MemberName,
    owners: readonly string[],
    { globalFunction = false } = {},
  ) => {
    const valid = (node: ts.Declaration) =>
      isDefaultLibrary(node) &&
      (isInterfaceMethod(node, owners) ||
        (globalFunction &&
          ts.isFunctionDeclaration(node) &&
          node.name?.text === name.text));
    const selected = checker.getResolvedSignature(call)?.declaration;
    const origins = declarations(name);
    return (
      !isNil(selected) &&
      !ts.isJSDocSignature(selected) &&
      valid(selected) &&
      origins.length > 0 &&
      origins.every(valid)
    );
  };
  /** `sessionStorage`・`window.localStorage` のように、標準 lib が宣言した Storage そのものか。 */
  const isLibraryStorage = (input: ts.Expression) => {
    const receiver = unwrapExpression(input);
    const name = ts.isIdentifier(receiver)
      ? receiver
      : ts.isPropertyAccessExpression(receiver) && !receiver.questionDotToken
        ? receiver.name
        : undefined;
    if (isNil(name) || !STORAGE_RECEIVERS.includes(name.text)) return false;
    const origins = declarations(name);
    return origins.length > 0 && origins.every(isDefaultLibrary);
  };
  /** 標準 lib の sessionStorage・localStorage の読み書き。 */
  const isStorageCall = (call: ts.CallExpression, value: ts.Expression) =>
    ts.isPropertyAccessExpression(value) &&
    !value.questionDotToken &&
    STORAGE_METHODS.includes(value.name.text) &&
    isLibraryStorage(value.expression) &&
    isDirectCall(call) &&
    call.arguments.every(isNonFunctionArgument) &&
    isLibraryInterfaceCall(call, value.name, ['Storage']);
  /** navigator からたどった、プッシュ通知の登録に使うブラウザの値か。 */
  const isBrowserPushValue = (input: ts.Expression): boolean => {
    if (isReassigned(input)) return false;
    const value = followAliases(input);
    if (isNil(value)) return false;
    if (ts.isCallExpression(value))
      return isPushMethodCall(value, unwrapExpression(value.expression));
    if (
      !ts.isPropertyAccessExpression(value) ||
      value.questionDotToken ||
      !PUSH_PROPERTIES.includes(value.name.text)
    )
      return false;
    const origins = declarations(value.name);
    if (
      origins.length === 0 ||
      !origins.every(
        (node) =>
          isDefaultLibrary(node) &&
          ts.isPropertySignature(node) &&
          // 標準 lib が readonly にしているので、別の値に差し替えられない
          (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Readonly) !== 0,
      )
    )
      return false;
    if (value.name.text !== 'serviceWorker')
      return isBrowserPushValue(value.expression);
    const root = unwrapExpression(value.expression);
    const roots = declarations(root);
    return (
      ts.isIdentifier(root) &&
      root.text === 'navigator' &&
      roots.length > 0 &&
      roots.every(isDefaultLibrary)
    );
  };
  const isPushMethodCall = (
    call: ts.CallExpression,
    value: ts.Expression,
  ): boolean => {
    if (!ts.isPropertyAccessExpression(value) || value.questionDotToken)
      return false;
    const owner = Object.hasOwn(PUSH_METHODS, value.name.text)
      ? PUSH_METHODS[value.name.text]
      : undefined;
    return (
      !isNil(owner) &&
      isDirectCall(call) &&
      call.arguments.every(isNonFunctionArgument) &&
      isLibraryInterfaceCall(call, value.name, [owner]) &&
      isBrowserPushValue(value.expression)
    );
  };
  /** Service Worker などの知らせに、`event.ports[0]?.postMessage('…')` で返事をする呼び出しか。 */
  const isMessagePortReply = (
    call: ts.CallExpression,
    value: ts.Expression,
  ) => {
    if (
      !ts.isPropertyAccessExpression(value) ||
      value.name.text !== 'postMessage'
    )
      return false;
    const port = unwrapExpression(value.expression);
    if (!ts.isElementAccessExpression(port)) return false;
    const ports = unwrapExpression(port.expression);
    if (!ts.isPropertyAccessExpression(ports)) return false;
    const origins = declarations(ports.name);
    const methods = declarations(value.name);
    // Workers の型を読み込む画面では、同じ名前の MessagePort が標準 lib に併合される
    const isPortMethod = (node: ts.Declaration) =>
      isInterfaceMethod(node, ['MessagePort']) &&
      (isDefaultLibrary(node) ||
        WORKERS_TYPES.test(
          node.getSourceFile().fileName.replaceAll('\\', '/'),
        ));
    return (
      ts.isNumericLiteral(port.argumentExpression) &&
      origins.length > 0 &&
      origins.every(
        (node) =>
          isDefaultLibrary(node) &&
          ts.isPropertySignature(node) &&
          ts.isInterfaceDeclaration(node.parent) &&
          node.parent.name.text === 'MessageEvent' &&
          node.name.getText() === 'ports',
      ) &&
      call.arguments.every(isNonFunctionArgument) &&
      methods.length > 0 &&
      methods.every(isPortMethod)
    );
  };
  /** `Notification.requestPermission()`。関数を渡す古い形は許さない。 */
  const isNotificationPermissionRequest = (
    call: ts.CallExpression,
    value: ts.Expression,
  ) => {
    if (
      !ts.isPropertyAccessExpression(value) ||
      value.questionDotToken ||
      value.name.text !== 'requestPermission' ||
      !isDirectCall(call) ||
      call.arguments.length > 0
    )
      return false;
    const receiver = unwrapExpression(value.expression);
    const isLibraryDeclared = (node: ts.Node) =>
      declarations(node).length > 0 &&
      declarations(node).every(isDefaultLibrary);
    return (
      ts.isIdentifier(receiver) &&
      receiver.text === 'Notification' &&
      isLibraryDeclared(receiver) &&
      isLibraryDeclared(value.name)
    );
  };
  /** `@supabase/ssr` の createBrowserClient の直接の呼び出し。 */
  const isBrowserClientCall = (node: ts.Expression) => {
    const call = unwrapExpression(node);
    return (
      ts.isCallExpression(call) &&
      isPackageExport(
        unwrapExpression(call.expression),
        '@supabase/ssr',
        'createBrowserClient',
      ) &&
      isDirectCall(call) &&
      call.arguments.every(isNonFunctionArgument)
    );
  };
  /**
   * `X.auth.signInWithOAuth(…)`・`X.auth.linkIdentity(…)` で、X が const で受けた値で、
   * return がすべて createBrowserClient の自作の関数から作った client のときだけ、外部の認証への遷移とみなす。
   */
  const isOAuthSignIn = (call: ts.CallExpression) => {
    const value = unwrapExpression(call.expression);
    if (
      !ts.isPropertyAccessExpression(value) ||
      value.questionDotToken ||
      !OAUTH_STARTERS.includes(value.name.text) ||
      !isDirectCall(call) ||
      !call.arguments.every(isNonFunctionArgument) ||
      !isPackageClassMember(value.name, ['GoTrueClient'], AUTH_JS)
    )
      return false;
    const auth = unwrapExpression(value.expression);
    if (
      !ts.isPropertyAccessExpression(auth) ||
      auth.questionDotToken ||
      auth.name.text !== 'auth' ||
      !ts.isIdentifier(auth.expression) ||
      isReassigned(auth.expression) ||
      hasPropertyWrite(auth.expression, 'auth')
    )
      return false;
    const initial = alias(auth.expression);
    const created = isNil(initial) ? undefined : unwrapExpression(initial);
    if (
      isNil(created) ||
      !ts.isCallExpression(created) ||
      !isDirectCall(created)
    )
      return false;
    const factory = index.resolveFunction(created.expression);
    if (isNil(factory) || isNil(index.filePath(factory.node))) return false;
    const returns = returnExpressions(factory);
    return returns.length > 0 && returns.every(isBrowserClientCall);
  };
  /** `window.open(data.url, …)` で、data が const の分割代入で受けた OAuth の開始の結果のときと、空の行き先のときだけ許す。 */
  const isOAuthPopup = (call: ts.CallExpression, value: ts.Expression) => {
    if (
      !ts.isPropertyAccessExpression(value) ||
      value.questionDotToken ||
      value.name.text !== 'open' ||
      !isDirectCall(call) ||
      !call.arguments.every(isNonFunctionArgument) ||
      !isLibraryInterfaceCall(call, value.name, ['Window'], {
        globalFunction: true,
      })
    )
      return false;
    const argument = call.arguments[0];
    const url = isNil(argument) ? undefined : unwrapExpression(argument);
    // 行き先が決まる前に、止められないよう先に開くウィンドウ
    if (!isNil(url) && ts.isStringLiteral(url) && url.text === '') return true;
    if (
      isNil(url) ||
      !ts.isPropertyAccessExpression(url) ||
      url.questionDotToken ||
      url.name.text !== 'url' ||
      !ts.isIdentifier(url.expression) ||
      hasPropertyWrite(url.expression, 'url')
    )
      return false;
    const info = bindingInfo(url.expression);
    if (
      isNil(info) ||
      !ts.isObjectBindingPattern(info.binding.parent) ||
      staticName(info.binding.propertyName ?? info.binding.name) !== 'data'
    )
      return false;
    // await は unwrapExpression が外すので、括弧だけを外して確かめる。
    let awaited: ts.Expression = info.initialized;
    while (ts.isParenthesizedExpression(awaited)) awaited = awaited.expression;
    if (!ts.isAwaitExpression(awaited)) return false;
    const signIn = unwrapExpression(awaited.expression);
    return ts.isCallExpression(signIn) && isOAuthSignIn(signIn);
  };
  /** `onAuthStateChange(…)` の戻り値から const で分割代入した auth-js の購読の unsubscribe。 */
  const isAuthUnsubscribe = (call: ts.CallExpression, value: ts.Expression) => {
    if (
      !ts.isPropertyAccessExpression(value) ||
      value.questionDotToken ||
      value.name.text !== 'unsubscribe' ||
      !isDirectCall(call) ||
      call.arguments.length > 0 ||
      !ts.isIdentifier(value.expression) ||
      hasPropertyWrite(value.expression, 'unsubscribe')
    )
      return false;
    const origins = declarations(value.name);
    if (
      origins.length === 0 ||
      !origins.every(
        (node) =>
          ts.isPropertySignature(node) &&
          ts.isInterfaceDeclaration(node.parent) &&
          node.parent.name.text === 'Subscription' &&
          AUTH_JS.test(node.getSourceFile().fileName.replaceAll('\\', '/')),
      )
    )
      return false;
    let binding = rawDeclaration(value.expression);
    while (
      !isNil(binding) &&
      ts.isBindingElement(binding) &&
      !binding.dotDotDotToken &&
      isNil(binding.initializer) &&
      ts.isObjectBindingPattern(binding.parent)
    )
      binding = binding.parent.parent;
    const initial = constValue(binding);
    const subscribed = isNil(initial) ? undefined : unwrapExpression(initial);
    if (
      isNil(subscribed) ||
      !ts.isCallExpression(subscribed) ||
      !isDirectCall(subscribed)
    )
      return false;
    const subscribe = unwrapExpression(subscribed.expression);
    return (
      ts.isPropertyAccessExpression(subscribe) &&
      subscribe.name.text === 'onAuthStateChange' &&
      isPackageClassMember(subscribe.name, ['GoTrueClient'], AUTH_JS)
    );
  };
  const isPureConstruction = (node: ts.NewExpression) =>
    isPureLibrarySignature(node) &&
    (node.arguments ?? []).every(isPureArgument);
  const callsFormHook = (node: ts.Expression) =>
    RHF_FORM_HOOKS.some((hook) =>
      callsPackageExport(node, 'react-hook-form', hook),
    );
  const callsFieldArray = (node: ts.Expression) =>
    callsPackageExport(node, 'react-hook-form', 'useFieldArray');
  /** フォームの hook の戻り値から取り出した、names のどれかのメソッドか。 */
  const isFormHookMethod = (
    value: ts.Expression,
    names: readonly string[],
    callsHook: (node: ts.Expression) => boolean,
  ) => {
    const binding = bindingInfo(value);
    if (!isNil(binding)) {
      const pattern = binding.binding.parent;
      return (
        ts.isObjectBindingPattern(pattern) &&
        names.includes(
          staticName(binding.binding.propertyName ?? binding.binding.name) ??
            '',
        ) &&
        !isReassigned(value) &&
        callsHook(binding.initialized)
      );
    }
    if (!ts.isPropertyAccessExpression(value) || value.questionDotToken)
      return false;
    const receiver = ts.isIdentifier(value.expression)
      ? alias(value.expression)
      : undefined;
    return (
      names.includes(value.name.text) &&
      !isNil(receiver) &&
      callsHook(receiver) &&
      !hasPropertyWrite(value.expression, value.name.text)
    );
  };
  const isRhfStateMethod = (value: ts.Expression) =>
    isFormHookMethod(value, RHF_STATE_METHODS, callsFormHook) ||
    isFormHookMethod(value, RHF_FIELD_ARRAY_METHODS, callsFieldArray);
  /** useForm・useFormContext の register を、そのまま呼んだ式か。 */
  const isRhfRegisterCall = (value: ts.Expression) => {
    const call = unwrapExpression(value);
    return (
      ts.isCallExpression(call) &&
      isNil(call.questionDotToken) &&
      isFormHookMethod(call.expression, RHF_REGISTER_METHODS, callsFormHook)
    );
  };
  /** Controller の render に直接渡された field の供給元を確認する。 */
  const isControllerField = (field: ts.Expression) => {
    if (!ts.isIdentifier(field) || isReassigned(field)) return false;
    const binding = rawDeclaration(field);
    if (
      isNil(binding) ||
      !ts.isBindingElement(binding) ||
      binding.initializer ||
      binding.dotDotDotToken ||
      !ts.isObjectBindingPattern(binding.parent) ||
      staticName(binding.propertyName ?? binding.name) !== 'field'
    )
      return false;
    const parameter = binding.parent.parent;
    if (!ts.isParameter(parameter) || parameter.initializer) return false;
    const render = parameter.parent;
    if (
      (!ts.isArrowFunction(render) && !ts.isFunctionExpression(render)) ||
      render.parameters[0] !== parameter ||
      !ts.isJsxExpression(render.parent)
    )
      return false;
    const attribute = render.parent.parent;
    if (
      !ts.isJsxAttribute(attribute) ||
      !ts.isIdentifier(attribute.name) ||
      attribute.name.text !== 'render'
    )
      return false;
    const opening = attribute.parent.parent;
    return (
      (ts.isJsxOpeningElement(opening) ||
        ts.isJsxSelfClosingElement(opening)) &&
      attribute.parent.properties.every(
        (prop) =>
          ts.isJsxAttribute(prop) &&
          (prop === attribute || staticName(prop.name) !== 'render'),
      ) &&
      !ts.isJsxNamespacedName(opening.tagName) &&
      isPackageExport(opening.tagName, 'react-hook-form', 'Controller')
    );
  };

  const isUseControllerField = (field: ts.Expression) => {
    const binding = bindingInfo(field);
    if (!isNil(binding))
      return (
        ts.isObjectBindingPattern(binding.binding.parent) &&
        staticName(binding.binding.propertyName ?? binding.binding.name) ===
          'field' &&
        !isReassigned(field) &&
        callsPackageExport(
          binding.initialized,
          'react-hook-form',
          'useController',
        ) &&
        !hasPropertyWrite(binding.initialized, 'field')
      );
    return (
      ts.isPropertyAccessExpression(field) &&
      !field.questionDotToken &&
      field.name.text === 'field' &&
      callsPackageExport(
        field.expression,
        'react-hook-form',
        'useController',
      ) &&
      !hasPropertyWrite(field.expression, 'field')
    );
  };

  const isRhfFieldCall = (value: ts.Expression) => {
    if (
      !ts.isPropertyAccessExpression(value) ||
      value.questionDotToken ||
      !['onChange', 'onBlur'].includes(value.name.text)
    )
      return false;
    const field = followAliases(value.expression);
    return (
      !isNil(field) &&
      (isControllerField(field) || isUseControllerField(field)) &&
      !hasPropertyWrite(value.expression, value.name.text)
    );
  };

  /** 引数（分割代入を含む）で受け取った値のメソッドか。 */
  const isParameterValue = (method: ts.Node) => {
    if (!ts.isPropertyAccessExpression(method)) return false;
    const declaration = rawDeclaration(method.expression);
    return (
      !isNil(declaration) &&
      (ts.isParameter(declaration) ||
        (ts.isBindingElement(declaration) &&
          ts.isParameter(ts.walkUpBindingElementsAndPatterns(declaration))))
    );
  };
  /** 引数で受け取ったルーター（useRouter が返す型のもの）のメソッドか。 */
  const isRouterMethod = (name: ts.MemberName) => {
    const found = checker.getSymbolAtLocation(name)?.declarations ?? [];
    return (
      isParameterValue(name.parent) &&
      found.length > 0 &&
      found.every(
        (node) =>
          ts.isInterfaceDeclaration(node.parent) &&
          packages['next/navigation'].test(node.getSourceFile().fileName),
      )
    );
  };

  const isRouterRefresh = (value: ts.Expression) => {
    const binding = bindingInfo(value);
    if (!isNil(binding))
      return (
        ts.isObjectBindingPattern(binding.binding.parent) &&
        staticName(binding.binding.propertyName ?? binding.binding.name) ===
          'refresh' &&
        !isReassigned(value) &&
        callsPackageExport(
          binding.initialized,
          'next/navigation',
          'useRouter',
        ) &&
        !hasPropertyWrite(binding.initialized, 'refresh')
      );
    return (
      ts.isPropertyAccessExpression(value) &&
      !value.questionDotToken &&
      value.name.text === 'refresh' &&
      (callsPackageExport(value.expression, 'next/navigation', 'useRouter') ||
        isRouterMethod(value.name)) &&
      !hasPropertyWrite(value.expression, value.name.text)
    );
  };

  /** 値を文字や鍵の一覧にするだけの呼出か。JSON に変換の関数を渡す形は含めない。 */
  const isPureGlobalMethod = (call: ts.CallExpression) => {
    const declaration = checker.getResolvedSignature(call)?.declaration;
    if (
      isNil(declaration) ||
      !ts.isMethodSignature(declaration) ||
      !isDefaultLibrary(declaration)
    )
      return false;
    const name = declaration.name.getText();
    // 失敗を拾うだけの関数は、その場で書いたものに限って中をたどる
    if (name === 'catch')
      return (
        isInterfaceMethod(declaration, ['Promise']) &&
        call.arguments.every(isInlineOrPlainArgument)
      );
    const [first, ...rest] = call.arguments;
    if (
      isNil(first) ||
      !isPlainArgument(first) ||
      !rest.every(isNonFunctionArgument)
    )
      return false;
    // 選んだ画像の見本の URL を作る・捨てる
    if (['createObjectURL', 'revokeObjectURL'].includes(name)) return true;
    return (
      (['parse', 'stringify'].includes(name) &&
        isInterfaceMethod(declaration, ['JSON'])) ||
      (name === 'keys' && isInterfaceMethod(declaration, ['ObjectConstructor']))
    );
  };

  /**
   * その場の値の計算だけで、Action の呼出や遷移につながらない呼出か。
   * 関数を受け取る引数は、その場で書いた関数に限り呼び元が中身をたどる。
   */
  const isPureCall = (call: ts.CallExpression, value: ts.Expression) => {
    if (RAMDA_PREDICATES.some((name) => isPackageExport(value, 'ramda', name)))
      return true;
    // 2つの値を比べるだけ。引数で関数を呼ぶ形も害は無いが、今の保留の記録が動くので対象にしない。
    if (
      isPackageExport(value, 'ramda', 'equals') &&
      !call.arguments.some((argument) =>
        ts.isCallExpression(unwrapExpression(argument)),
      )
    )
      return true;
    // つかんだものが並べ替えの項目かを確かめるだけの関数。
    if (isPackageExport(value, '@dnd-kit/react/sortable', 'isSortable'))
      return true;
    // Next の合図（redirect など）を投げ直すだけで、受け取った値から先へは進まない。
    if (isPackageExport(value, 'next/navigation', 'unstable_rethrow'))
      return true;
    if (isRhfStateMethod(value)) return true;
    if (surface && isPackageExport(value, 'ulid', 'ulid'))
      return call.arguments.every(isPlainArgument);
    // UI は R2 呼出の受け手も読むため、正規のコンテキスト取得自体も通す。
    if (surface && isCloudflareContextCall(call)) return true;
    if (isPatternCall(call)) return true;
    if (isBrowserClientCall(call)) return true;
    if (
      isDirectCall(call) &&
      ts.isPropertyAccessExpression(value) &&
      value.name.text === 'clone' &&
      isNextClassMember(value, ['NextURL'])
    )
      return call.arguments.every(isNonFunctionArgument);
    if (isPureGlobalMethod(call)) return true;
    if (
      LOGGER_EXPORTS.some((name) =>
        isPackageExport(value, '@logtape/logtape', name),
      ) &&
      !call.arguments.some(containsFunction)
    )
      return true;
    return isPureLibrarySignature(call) && call.arguments.every(isPureArgument);
  };
  /** any・unknown・制約の無い型パラメーターは関数でありうるので、関数として扱う。 */
  const isCallable = (type: ts.Type): boolean => {
    if ((type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0)
      return true;
    // isTypeParameter() の型ガードは以降の type を never に絞るので、flags で判定する
    if ((type.flags & ts.TypeFlags.TypeParameter) !== 0) {
      const constraint = checker.getBaseConstraintOfType(type);
      return isNil(constraint) || constraint === type || isCallable(constraint);
    }
    if (type.getCallSignatures().length > 0) return true;
    return type.isUnion() || type.isIntersection()
      ? type.types.some(isCallable)
      : false;
  };
  /** DOM の読み取り・スクロールだけを、選ばれた宣言と全宣言の両方で照合する。 */
  const domKind = (call: ts.CallExpression, value: ts.Expression) => {
    const name = ts.isIdentifier(value) ? value.text : propertyName(value);
    if (
      isNil(name) ||
      (!DOM_READ_METHODS.includes(name) && !DOM_FOCUS_METHODS.includes(name))
    )
      return undefined;
    if (!isDirectCall(call) || !call.arguments.every(isPlainArgument))
      return undefined;
    const global = ts.isIdentifier(value);
    if (global && name !== 'getComputedStyle') return undefined;
    if (!global && !ts.isPropertyAccessExpression(value)) return undefined;
    const valid = (node: ts.Declaration) =>
      isDefaultLibrary(node) &&
      ((name === 'getComputedStyle' &&
        ts.isFunctionDeclaration(node) &&
        node.name?.text === name) ||
        (!global && isInterfaceMethod(node, DOM_METHOD_OWNERS)));
    const selected = checker.getResolvedSignature(call)?.declaration;
    const origins = declarations(
      ts.isPropertyAccessExpression(value) ? value.name : value,
    );
    if (
      isNil(selected) ||
      ts.isJSDocSignature(selected) ||
      !valid(selected) ||
      origins.length === 0 ||
      !origins.every(valid)
    )
      return undefined;
    return DOM_FOCUS_METHODS.includes(name) ? 'focus' : 'pure';
  };
  /** Hono の要求・応答のメソッド（c.json・c.req.param など）、応答の中身を読む parseResponse()、次の処理へ渡す next()。 */
  const isHonoMemberCall = (value: ts.Expression) => {
    if (isPackageExport(value, 'hono/client', 'parseResponse')) return true;
    if (ts.isIdentifier(value)) {
      const { aliasSymbol } = checker.getTypeAtLocation(value);
      return (
        aliasSymbol?.name === 'Next' &&
        !isNil(aliasSymbol.declarations) &&
        aliasSymbol.declarations.every(isHonoDeclaration)
      );
    }
    if (!ts.isPropertyAccessExpression(value)) return false;
    const origins = checker.getSymbolAtLocation(value.name)?.declarations ?? [];
    return (
      origins.length > 0 &&
      origins.every(
        (node) =>
          isHonoDeclaration(node) &&
          (ts.isClassDeclaration(node.parent) ||
            ts.isInterfaceDeclaration(node.parent)) &&
          HONO_REQUEST_TYPES.includes(node.parent.name?.text ?? ''),
      )
    );
  };
  const classifyTrustedCall = (
    call: ts.CallExpression,
    value: ts.Expression,
  ) => {
    if (isStateHook(value) || isStateSetter(value))
      return call.arguments.every(isStateArgument) && !isReassigned(value)
        ? 'local-state'
        : undefined;
    if (
      isRhfFieldCall(value) ||
      isRouterRefresh(value) ||
      timerKind(context, call) === 'clear'
    )
      return 'local-state';
    if (isHonoMemberCall(value)) return 'pure';
    if (isQueryCacheCall(call, value) || isQueryHookFetch(call, value))
      return 'query-cache';
    if (isOAuthSignIn(call) || isOAuthPopup(call, value))
      return 'external-navigation';
    if (isStorageCall(call, value)) return 'local-state';
    if (isAuthUnsubscribe(call, value)) return 'external-io';
    if (
      isPushMethodCall(call, value) ||
      isMessagePortReply(call, value) ||
      isNotificationPermissionRequest(call, value)
    )
      return 'external-io';
    if (isExternalIo(call, unwrapExpression(call.expression)))
      return 'external-io';
    if (isEventCall(call, value)) return 'event';
    const receiver = focusReceiver(value);
    if (!isNil(receiver) && isFocusCall(value, receiver)) return 'focus';
    if (isNil(receiver)) {
      const dom = domKind(call, unwrapExpression(call.expression));
      if (!isNil(dom)) return dom;
    }
    if (isPromiseSettler(value) || isAtomWriteAccess(call, value))
      return 'local-state';
    return isPureCall(call, value) ? 'pure' : undefined;
  };
  /** 関数式の引数で、書き換えの無いもの。 */
  const inlineParameter = (value: ts.Expression) => {
    if (!ts.isIdentifier(value)) return undefined;
    const parameter = rawDeclaration(value);
    if (
      isNil(parameter) ||
      !ts.isParameter(parameter) ||
      !ts.isIdentifier(parameter.name) ||
      !(
        ts.isArrowFunction(parameter.parent) ||
        ts.isFunctionExpression(parameter.parent)
      ) ||
      // this 引数は位置を1つずらすので、引数の役割を位置で決められない。
      parameter.parent.parameters.some(
        (item) => ts.isIdentifier(item.name) && item.name.text === 'this',
      ) ||
      isProjectReassigned(parameter)
    )
      return undefined;
    let argument: ts.Node = parameter.parent;
    while (ts.isParenthesizedExpression(argument.parent))
      argument = argument.parent;
    return {
      position: parameter.parent.parameters.indexOf(parameter),
      fn: parameter.parent,
      argument,
    };
  };
  /** 標準 lib の `new Promise(executor)` の executor が受けた resolve・reject。 */
  const isPromiseSettler = (value: ts.Expression) => {
    const parameter = inlineParameter(value);
    if (isNil(parameter) || parameter.position > 1) return false;
    const construction = parameter.argument.parent;
    if (
      !ts.isNewExpression(construction) ||
      construction.arguments?.[0] !== parameter.argument
    )
      return false;
    const created = unwrapExpression(construction.expression);
    const origins = ts.isIdentifier(created) ? declarations(created) : [];
    return (
      origins.length > 0 &&
      origins.every(isDefaultLibrary) &&
      ts.isIdentifier(created) &&
      created.text === 'Promise'
    );
  };
  /** jotai の `atom(null, write)` の write が受けた get・set で、同じプロジェクトの primitive atom を扱う呼び出し。 */
  const isAtomWriteAccess = (call: ts.CallExpression, value: ts.Expression) => {
    const parameter = inlineParameter(value);
    if (isNil(parameter) || parameter.position > 1) return false;
    const atom = parameter.argument.parent;
    const [target, ...values] = call.arguments;
    return (
      ts.isCallExpression(atom) &&
      atom.arguments[1] === parameter.argument &&
      callsPackageExport(atom, 'jotai', 'atom') &&
      !isNil(target) &&
      isPrimitiveAtom(target) &&
      (parameter.position === 0
        ? values.length === 0
        : values.length === 1 && values.every(isStateArgument))
    );
  };
  // 型エラーになる import 先からの再代入も、抽出時には宣言元に結び付ける。
  let reassignedDeclarations: Set<ts.Declaration> | undefined;
  const isProjectReassigned = (declaration: ts.Declaration) => {
    if (isNil(reassignedDeclarations)) {
      const written = new Set<ts.Declaration>();
      const visit = (node: ts.Node) => {
        if (
          (ts.isIdentifier(node) ||
            ts.isPropertyAccessExpression(node) ||
            ts.isShorthandPropertyAssignment(node)) &&
          isWritten(node)
        ) {
          const symbol = ts.isShorthandPropertyAssignment(node)
            ? checker.getShorthandAssignmentValueSymbol(node)
            : checker.getSymbolAtLocation(
                ts.isPropertyAccessExpression(node) ? node.name : node,
              );
          const origin =
            !isNil(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0
              ? checker.getAliasedSymbol(symbol)
              : symbol;
          for (const target of origin?.declarations ?? []) written.add(target);
        }
        ts.forEachChild(node, visit);
      };
      for (const { sourceFile } of context.files) visit(sourceFile);
      reassignedDeclarations = written;
    }
    return reassignedDeclarations.has(declaration);
  };
  const cloudflareBindings = createCloudflareBindings(context, index, {
    bindingInfo,
    constValue,
    declarations,
    isContextCall: isCloudflareContextCall,
    isBindingDeclaration: (node) =>
      ((ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)) &&
        node.name?.text === 'R2Bucket' &&
        WORKERS_TYPES.test(
          node.getSourceFile().fileName.replaceAll('\\', '/'),
        )) ||
      isServiceClass(node),
    isReadOnlyCall: (call) =>
      RAMDA_PREDICATES.some((predicate) =>
        isPackageExport(unwrapExpression(call.expression), 'ramda', predicate),
      ),
    isReassigned,
    isProjectReassigned,
    sole,
    staticName,
  });
  const jotaiAtomCall = (argument: ts.Expression) => {
    const reference = unwrapExpression(argument);
    if (
      !ts.isIdentifier(reference) &&
      !ts.isPropertyAccessExpression(reference)
    )
      return undefined;
    const declaration = sole(
      declarations(
        ts.isPropertyAccessExpression(reference) ? reference.name : reference,
      ),
    );
    const initialized = constValue(declaration);
    if (
      isNil(declaration) ||
      isNil(initialized) ||
      isNil(index.filePath(declaration))
    )
      return undefined;
    const call = unwrapExpression(initialized);
    return ts.isCallExpression(call) &&
      callsPackageExport(call, 'jotai', 'atom') &&
      !isProjectReassigned(declaration)
      ? call
      : undefined;
  };
  const isPrimitiveAtom = (argument: ts.Expression) => {
    const atom = jotaiAtomCall(argument);
    const initial = atom?.arguments[0];
    if (atom?.arguments.length !== 1 || isNil(initial)) return false;
    const value = followAliases(initial);
    return (
      !isNil(value) &&
      !isCallable(checker.getTypeAtLocation(initial)) &&
      !isCallable(checker.getTypeAtLocation(value))
    );
  };
  /** write に渡される get・set は、同じプロジェクトの primitive atom だけを操作できる。 */
  const isLocalAtomWrite = (
    write: ts.ArrowFunction | ts.FunctionExpression,
  ) => {
    const [get, set] = write.parameters;
    const isAllowedCall = (call: ts.CallExpression) => {
      const callee = followAliases(call.expression);
      if (isNil(callee)) return false;
      const parameter = ts.isIdentifier(callee)
        ? rawDeclaration(callee)
        : undefined;
      if (!isNil(parameter) && (parameter === get || parameter === set)) {
        const [target, ...values] = call.arguments;
        return (
          !isNil(target) &&
          !isProjectReassigned(parameter) &&
          isPrimitiveAtom(target) &&
          values.every(isStateArgument)
        );
      }
      return (
        isNil(index.resolveFunction(call.expression)) &&
        !isNil(classifyTrustedCall(call, callee))
      );
    };
    const hasUnknownCall = (node: ts.Node): true | undefined => {
      if (
        (ts.isCallExpression(node) && !isAllowedCall(node)) ||
        (ts.isNewExpression(node) &&
          !isPureConstruction(node) &&
          !isQueryConstruction(node)) ||
        ts.isTaggedTemplateExpression(node)
      )
        return true;
      return ts.forEachChild(node, hasUnknownCall);
    };
    return !ts.forEachChild(write, hasUnknownCall);
  };
  const isJotaiSetter = (value: ts.Expression) => {
    const tuple = tupleSetter(value);
    const hook = isNil(tuple) ? value : followAliases(tuple);
    if (
      isNil(hook) ||
      !ts.isCallExpression(hook) ||
      !callsPackageExport(
        hook,
        'jotai',
        isNil(tuple) ? 'useSetAtom' : 'useAtom',
      )
    )
      return false;
    const [target] = hook.arguments;
    if (isNil(target)) return false;
    const atom = jotaiAtomCall(target);
    const [read, write] = atom?.arguments ?? [];
    return (
      atom?.arguments.length === 2 &&
      read?.kind === ts.SyntaxKind.NullKeyword &&
      !isNil(write) &&
      (ts.isArrowFunction(write) || ts.isFunctionExpression(write)) &&
      isLocalAtomWrite(write)
    );
  };
  /** 状態の更新や DOM 操作など、依存先や操作の到達先を持たない呼出を分類する。 */
  const trustedKind = (call: ts.CallExpression) => {
    const value = followAliases(call.expression);
    if (isNil(value)) return undefined;
    if (surface && isJotaiSetter(value)) return 'local-state';
    return classifyTrustedCall(call, value);
  };
  /** JSXから渡された状態更新関数の実装由来と、呼び出し側の引数を検査する。 */
  const isTrustedPropCallback = (
    call: ts.CallExpression | undefined,
    input: ts.Expression,
  ) => {
    const value = followAliases(input);
    if (isNil(value) || isReassigned(input) || isReassigned(value))
      return false;
    const setter = tupleSetter(value);
    const stateUpdate =
      isStateSetter(value) ||
      (!isNil(setter) && callsPackageExport(setter, 'react', 'useReducer'));
    return (
      (stateUpdate && (isNil(call) || call.arguments.every(isStateArgument))) ||
      (!isNil(call) && (isRhfStateMethod(value) || isRhfFieldCall(value)))
    );
  };
  const callKind = (input: ts.Expression) => {
    const value = followAliases(input);
    if (isNil(value)) return undefined;
    if (isPackageExport(value, 'react', 'startTransition')) return 'transition';
    const binding = bindingInfo(value);
    if (!isNil(binding)) {
      const pattern = binding.binding.parent;
      if (
        ts.isObjectBindingPattern(pattern) &&
        staticName(binding.binding.propertyName ?? binding.binding.name) ===
          'handleSubmit' &&
        callsFormHook(binding.initialized)
      )
        return 'rhf';
    }
    const setter = tupleSetter(value);
    if (!isNil(setter) && callsPackageExport(setter, 'react', 'useTransition'))
      return 'transition';
    if (ts.isPropertyAccessExpression(value) && !value.questionDotToken) {
      const receiver = ts.isIdentifier(value.expression)
        ? alias(value.expression)
        : undefined;
      if (isNil(receiver)) return undefined;
      if (
        value.name.text === 'handleSubmit' &&
        callsFormHook(receiver) &&
        !hasPropertyWrite(value.expression, value.name.text)
      )
        return 'rhf';
      if (
        ['push', 'replace'].includes(value.name.text) &&
        callsPackageExport(receiver, 'next/navigation', 'useRouter') &&
        !hasPropertyWrite(value.expression, value.name.text)
      )
        return 'navigation';
    }
    return undefined;
  };
  return {
    alias,
    bindingInfo,
    callKind,
    declarations,
    hasPropertyWrite,
    importOrigin,
    isPackageExport,
    isPureConstruction,
    isQueryConstruction,
    isReassigned,
    isRhfControllerField: (value: ts.Expression) =>
      isControllerField(value) || isUseControllerField(value),
    isRhfRegisterCall,
    isReactMemo,
    isTrustedPropCallback,
    isUseStateSetter,
    rawDeclaration,
    sole,
    staticName,
    trustedKind,
  };
};
