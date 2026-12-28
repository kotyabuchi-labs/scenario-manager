import { isNil } from 'ramda';
import ts from 'typescript';

import {
  createDependencyProvenance,
  unwrapExpression,
} from './dependencyProvenance';
import { isProgramValueWritten, typeOnlyAlias } from './localParameterCallers';
import { contextValueAttribute } from './reactContextValues';
import { createChildSlotVerifier } from './surfaceChildForwarding';
import {
  createStaticPandaClassVerifier,
  isDecorativePhosphorIcon,
} from './surfaceDecorativeIcons';
import {
  createLinkButtonVerifier,
  LINK_BUTTON_PATH,
} from './surfaceLinkButton';
import {
  createReactContextProviderVerifier,
  createReactSuspenseVerifier,
} from './surfaceReactBoundaries';

import type { SourceContext } from '../source';
import type { SourceIndex } from '../sourceIndex';
import type { SurfaceEvent } from '../surfaceSchema';

const REPO_BUTTON_PATH = 'src/components/elements/button/button.tsx';

/**
 * supplementary: 中身の分からない spread だけから来うるときは操作にしない補助のイベント。
 * 未知の spread から来うる未対応のイベントは、もともと診断も操作も作っていない。
 */
type EventProp = { name: string; event: SurfaceEvent; supplementary?: true };
type Opening = ts.JsxOpeningElement | ts.JsxSelfClosingElement;

const clickCaptureEvent: EventProp = {
  name: 'onClickCapture',
  event: 'click-capture',
  supplementary: true,
};
// Ark の Dialog と Drawer は、閉じる動きが終わったあとに onExitComplete を呼ぶ。
const exitCompleteEvent: EventProp = {
  name: 'onExitComplete',
  event: 'exit-complete',
  supplementary: true,
};
const intrinsicEvents: readonly EventProp[] = [
  { name: 'onClick', event: 'click' },
  { name: 'onChange', event: 'change' },
  { name: 'onSelect', event: 'select' },
  clickCaptureEvent,
  { name: 'onDoubleClick', event: 'double-click', supplementary: true },
  { name: 'onMouseDown', event: 'mouse-down', supplementary: true },
  { name: 'onMouseLeave', event: 'mouse-leave', supplementary: true },
  { name: 'onKeyDown', event: 'key-down', supplementary: true },
  { name: 'onKeyUp', event: 'key-up', supplementary: true },
  { name: 'onBlur', event: 'blur', supplementary: true },
  { name: 'onScroll', event: 'scroll', supplementary: true },
  {
    name: 'onCompositionStart',
    event: 'composition-start',
    supplementary: true,
  },
  { name: 'onCompositionEnd', event: 'composition-end', supplementary: true },
  { name: 'onError', event: 'error', supplementary: true },
];
const formEvents: readonly EventProp[] = [
  { name: 'onSubmit', event: 'submit' },
  { name: 'action', event: 'form-action' },
];
const navigationEvents: readonly EventProp[] = [
  { name: 'href', event: 'navigate' },
];
// next/link はクリックのあと、クライアントの遷移の直前に onNavigate を呼ぶ。
const nextLinkEvents: readonly EventProp[] = [
  ...navigationEvents,
  { name: 'onClick', event: 'click', supplementary: true },
  { name: 'onNavigate', event: 'before-navigate', supplementary: true },
];
const dragEvents: readonly EventProp[] = [
  { name: 'onDragEnd', event: 'drag-end' },
];
const arkEvents = new Map<string, readonly EventProp[]>([
  [
    'Dialog.Root',
    [{ name: 'onOpenChange', event: 'open-change' }, exitCompleteEvent],
  ],
  [
    'Combobox.Root',
    [
      { name: 'onValueChange', event: 'change' },
      { name: 'onOpenChange', event: 'open-change' },
    ],
  ],
  [
    'Select.Root',
    [
      { name: 'onValueChange', event: 'select' },
      { name: 'onOpenChange', event: 'open-change' },
    ],
  ],
  ['Tabs.Root', [{ name: 'onValueChange', event: 'select' }]],
  ['Switch.Root', [{ name: 'onCheckedChange', event: 'change' }]],
  // RootのUse*Propsと各部位のHTMLPropsにある操作を追う。
  ['ToggleGroup.Root', [{ name: 'onValueChange', event: 'change' }]],
  ['ToggleGroup.Item', [{ name: 'onClick', event: 'click' }]],
  ['RadioGroup.Root', [{ name: 'onValueChange', event: 'change' }]],
  ['RadioGroup.Item', [{ name: 'onClick', event: 'click' }, clickCaptureEvent]],
  ['RadioGroup.ItemHiddenInput', [{ name: 'onChange', event: 'change' }]],
  ['RatingGroup.Root', [{ name: 'onValueChange', event: 'change' }]],
  ['RatingGroup.Item', [{ name: 'onClick', event: 'click' }]],
  ['NumberInput.Root', [{ name: 'onValueChange', event: 'change' }]],
  ['NumberInput.Input', intrinsicEvents],
  ['NumberInput.IncrementTrigger', [{ name: 'onClick', event: 'click' }]],
  ['NumberInput.DecrementTrigger', [{ name: 'onClick', event: 'click' }]],
  ['Select.Trigger', [{ name: 'onClick', event: 'click' }]],
  ['Select.ClearTrigger', [{ name: 'onClick', event: 'click' }]],
  ['Select.Item', [{ name: 'onClick', event: 'click' }]],
  ['Select.HiddenSelect', [{ name: 'onChange', event: 'change' }]],
  ['ark.div', intrinsicEvents],
]);
const arkSlots = new Set([
  ...arkEvents.keys(),
  'Dialog.Backdrop',
  'Dialog.CloseTrigger',
  'Dialog.Content',
  'Dialog.Description',
  'Dialog.Positioner',
  'Dialog.Title',
  'Dialog.Trigger',
  'Portal',
  'Switch.Control',
  'Switch.HiddenInput',
  'Switch.Label',
  'Switch.Thumb',
  'RadioGroup.Indicator',
  'RadioGroup.ItemControl',
  'RadioGroup.ItemText',
  'RadioGroup.Label',
  'RatingGroup.Control',
  'RatingGroup.Label',
  'NumberInput.Control',
  'NumberInput.Label',
  'NumberInput.Scrubber',
  'NumberInput.ValueText',
  'Select.Control',
  'Select.Content',
  'Select.Indicator',
  'Select.ItemGroup',
  'Select.ItemGroupLabel',
  'Select.ItemIndicator',
  'Select.ItemText',
  'Select.Label',
  'Select.List',
  'Select.Positioner',
  'Select.ValueText',
]);

const drawerSlotFiles = new Map([
  ['Drawer.Root', 'drawer-root'],
  ['Drawer.Backdrop', 'drawer-backdrop'],
  ['Drawer.Positioner', 'drawer-positioner'],
  ['Drawer.Content', 'drawer-content'],
  ['Drawer.Title', 'drawer-title'],
  ['Drawer.Description', 'drawer-description'],
  ['Drawer.Trigger', 'drawer-trigger'],
  ['Drawer.CloseTrigger', 'drawer-close-trigger'],
  ['Drawer.Grabber', 'drawer-grabber'],
  ['Drawer.GrabberIndicator', 'drawer-grabber-indicator'],
]);

/** 条件付きconstで Dialog の同じ役割と入れ替えて使う Drawer の部位。 */
const conditionalDrawerSlots = new Set([
  'Drawer.Title',
  'Drawer.Description',
  'Drawer.Trigger',
  'Drawer.CloseTrigger',
]);

const conditionalDialogSlots = new Set([
  'Dialog.CloseTrigger',
  'Dialog.Description',
  'Dialog.Title',
  'Dialog.Trigger',
]);

const checkedQualifiers = new WeakMap<ts.Symbol, boolean>();
const safeQualifier = (
  checker: ts.TypeChecker,
  symbol: ts.Symbol,
  declaration: ts.Declaration,
) => {
  const cached = checkedQualifiers.get(symbol);
  if (!isNil(cached)) return cached;
  let safe = true;
  const visit = (node: ts.Node) => {
    if (
      ts.isIdentifier(node) &&
      checker.getSymbolAtLocation(node) === symbol &&
      !ts.isImportClause(node.parent) &&
      !ts.isImportSpecifier(node.parent) &&
      !ts.isNamespaceImport(node.parent) &&
      !(
        ts.isQualifiedName(node.parent) &&
        ts.isTypeQueryNode(node.parent.parent)
      ) &&
      !ts.isTypeQueryNode(node.parent)
    ) {
      let access: ts.Node = node;
      while (
        (ts.isPropertyAccessExpression(access.parent) ||
          ts.isElementAccessExpression(access.parent)) &&
        access.parent.expression === access
      )
        access = access.parent;
      const parent = access.parent;
      const assignment =
        ts.isBinaryExpression(parent) &&
        parent.left === access &&
        parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment;
      const update =
        (ts.isPrefixUnaryExpression(parent) ||
          ts.isPostfixUnaryExpression(parent)) &&
        (parent.operator === ts.SyntaxKind.PlusPlusToken ||
          parent.operator === ts.SyntaxKind.MinusMinusToken);
      safe =
        access !== node &&
        !assignment &&
        !update &&
        !ts.isDeleteExpression(parent);
    }
    if (safe) ts.forEachChild(node, visit);
  };
  visit(declaration.getSourceFile());
  checkedQualifiers.set(symbol, safe);
  return safe;
};

const normalizePath = (path: string) => path.replaceAll('\\', '/');

const importIdentity = (context: SourceContext, input: ts.Expression) => {
  const checker = context.checker;
  const seen = new Set<ts.Symbol>();
  const find = (
    expression: ts.Expression,
    members: string[],
  ):
    | {
        moduleName: string;
        name: string;
        packageName: string;
      }
    | undefined => {
    const node = unwrapExpression(expression);
    if (ts.isPropertyAccessExpression(node))
      return find(node.expression, [node.name.text, ...members]);
    if (!ts.isIdentifier(node)) return undefined;
    const symbol = checker.getSymbolAtLocation(node);
    if (isNil(symbol) || seen.has(symbol) || symbol.declarations?.length !== 1)
      return undefined;
    seen.add(symbol);
    const declaration = symbol.declarations[0];
    if (isNil(declaration)) return undefined;
    if (
      ts.isVariableDeclaration(declaration) &&
      ts.isVariableDeclarationList(declaration.parent) &&
      declaration.parent.flags & ts.NodeFlags.Const &&
      !isNil(declaration.initializer)
    )
      return find(declaration.initializer, members);
    const imported = ts.isImportSpecifier(declaration)
      ? {
          name: (declaration.propertyName ?? declaration.name).text,
          statement: declaration.parent.parent.parent,
        }
      : ts.isImportClause(declaration)
        ? { name: 'default', statement: declaration.parent }
        : ts.isNamespaceImport(declaration)
          ? { name: '', statement: declaration.parent.parent }
          : undefined;
    if (
      isNil(imported) ||
      !ts.isImportDeclaration(imported.statement) ||
      imported.statement.importClause?.isTypeOnly ||
      (ts.isImportSpecifier(declaration) && declaration.isTypeOnly) ||
      !ts.isStringLiteralLike(imported.statement.moduleSpecifier)
    )
      return undefined;
    const specifier = imported.statement.moduleSpecifier;
    const moduleName = specifier.text;
    const packageName = moduleName
      .split('/')
      .slice(0, moduleName.startsWith('@') ? 2 : 1)
      .join('/');
    const module = checker.getSymbolAtLocation(specifier);
    const target =
      symbol.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(symbol)
        : symbol;
    const acceptedPaths = [`/node_modules/${packageName}/`];
    if (packageName === 'react' || packageName === 'react-dom')
      acceptedPaths.push(`/node_modules/@types/${packageName}/`);
    const fromPackage = (value: ts.Symbol | undefined) =>
      value?.declarations?.some((item) =>
        acceptedPaths.some((path) =>
          normalizePath(item.getSourceFile().fileName).includes(path),
        ),
      ) === true;
    if (!fromPackage(module) || !fromPackage(target)) return undefined;
    if (
      packageName === '@ark-ui/react' &&
      members.length > 0 &&
      !safeQualifier(checker, symbol, declaration)
    )
      return undefined;
    if (
      moduleName === 'react' &&
      members.length === 1 &&
      members[0] === 'forwardRef' &&
      !safeQualifier(checker, symbol, declaration)
    )
      return undefined;
    return {
      moduleName,
      packageName,
      name: [imported.name, ...members].filter(Boolean).join('.'),
    };
  };
  return find(input, []);
};

const functionReturns = (
  body: ts.ConciseBody,
  resolveCondition?: (node: ts.Expression) => boolean | undefined,
) => {
  if (!ts.isBlock(body)) return [body];
  const returns: ts.Expression[] = [];
  const visit = (node: ts.Node): boolean => {
    if (ts.isFunctionLike(node)) return false;
    if (ts.isReturnStatement(node)) {
      if (!isNil(node.expression)) returns.push(node.expression);
      return true;
    }
    if (!isNil(resolveCondition)) {
      if (ts.isBlock(node)) return node.statements.some(visit);
      if (ts.isIfStatement(node)) {
        const condition = resolveCondition(node.expression);
        const returnsFromThen =
          condition !== false && visit(node.thenStatement);
        const returnsFromElse =
          condition !== true &&
          !isNil(node.elseStatement) &&
          visit(node.elseStatement);
        return condition === true
          ? returnsFromThen
          : condition === false
            ? returnsFromElse
            : returnsFromThen && returnsFromElse;
      }
    }
    ts.forEachChild(node, (child) => {
      visit(child);
    });
    return false;
  };
  visit(body);
  return returns;
};

const openingOf = (expression: ts.Expression): Opening | undefined => {
  const node = unwrapExpression(expression);
  if (ts.isJsxElement(node)) return node.openingElement;
  return ts.isJsxSelfClosingElement(node) ? node : undefined;
};

const isGeneratedStyled = (
  context: SourceContext,
  expression: ts.Expression,
) => {
  const checker = context.checker;
  const symbol = checker.getSymbolAtLocation(expression);
  const source = symbol?.declarations?.[0];
  if (
    isNil(symbol) ||
    isNil(source) ||
    !ts.isImportSpecifier(source) ||
    (source.propertyName ?? source.name).text !== 'styled'
  )
    return false;
  const statement = source.parent.parent.parent;
  if (
    !ts.isImportDeclaration(statement) ||
    !ts.isStringLiteralLike(statement.moduleSpecifier) ||
    !['styled-system/jsx', '@/styled-system/jsx'].includes(
      statement.moduleSpecifier.text,
    ) ||
    !(symbol.flags & ts.SymbolFlags.Alias)
  )
    return false;
  const root = `${normalizePath(context.root)}/`;
  const target = checker.getAliasedSymbol(symbol);
  return (
    target.declarations?.some((item) => {
      const absolute = normalizePath(item.getSourceFile().fileName);
      if (!absolute.startsWith(root)) return false;
      const relative = absolute.slice(root.length);
      return (
        relative.startsWith('styled-system/jsx/') &&
        context.manifest.files.some(({ path }) => path === relative)
      );
    }) === true
  );
};

// src/lib/create-style-context.tsx の実行時の構文の写し。
// 元のファイルを変更したら、この写しも同じ形に直す。型注釈や整形の違いは許容する。
const styleContextSource = ts.createSourceFile(
  'create-style-context.tsx',
  `
  'use client';
  import { createContext, forwardRef, useContext } from 'react';
  const StyleContext = createContext(null);
  export const createStyleContext = (recipe) => {
    const variantKeys = new Set(recipe.variantKeys);
    const useStyleContext = () => {
      const context = useContext(StyleContext);
      if (!context) {
        throw new Error('useStyleContext must be used within a StyleContext.Provider');
      }
      return context;
    };
    const withProvider = (Component, slot) => {
      const StyledComponent = forwardRef((props, ref) => {
        const { className, ...rest } = props;
        const entries = Object.entries(rest);
        const variantProps = Object.fromEntries(
          entries.filter(([key]) => variantKeys.has(key)),
        );
        const elementProps = Object.fromEntries(
          entries.filter(([key]) => !variantKeys.has(key)),
        );
        const styles = recipe(variantProps);
        const slotClassName = styles[slot];
        return (
          <StyleContext.Provider value={styles}>
            <Component
              ref={ref}
              className={className ? \`\${slotClassName} \${className}\` : slotClassName}
              {...elementProps}
            />
          </StyleContext.Provider>
        );
      });
      StyledComponent.displayName = \`Styled\${Component.displayName || Component.name || 'Component'}\`;
      return StyledComponent;
    };
    const withContext = (Component, slot) => {
      const StyledComponent = forwardRef((props, ref) => {
        const { className, ...rest } = props;
        const styles = useStyleContext();
        const slotClassName = styles[slot];
        return (
          <Component
            ref={ref}
            className={className ? \`\${slotClassName} \${className}\` : slotClassName}
            {...rest}
          />
        );
      });
      StyledComponent.displayName = \`Styled\${Component.displayName || Component.name || 'Component'}\`;
      return StyledComponent;
    };
    return { withProvider, withContext };
  };
  `,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);

const runtimeNode = (node: ts.Node): ts.Node => {
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node))
    return runtimeNode(node.expression);
  return node;
};

const runtimeChildren = (node: ts.Node) => {
  const children: ts.Node[] = [];
  ts.forEachChild(node, (child) => {
    if (
      !ts.isTypeNode(child) &&
      !ts.isTypeParameterDeclaration(child) &&
      !ts.isTypeAliasDeclaration(child) &&
      !(ts.isImportSpecifier(child) && child.isTypeOnly) &&
      !(ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces)
    )
      children.push(runtimeNode(child));
  });
  return children;
};

/** 固定のラッパーからのprops転送を認め、操作属性の変更を含む別の実装は拒否する。 */
const sameRuntime = (actual: ts.Node, expected: ts.Node): boolean => {
  if (actual.kind !== expected.kind) return false;
  if (
    ts.isVariableDeclarationList(actual) &&
    (actual.flags & ts.NodeFlags.BlockScoped) !==
      (expected.flags & ts.NodeFlags.BlockScoped)
  )
    return false;
  // 演算子は子ノードでなく値で持つため、子の照合だけでは書き換えを拾えない。
  if (
    (ts.isPrefixUnaryExpression(actual) ||
      ts.isPostfixUnaryExpression(actual)) &&
    (ts.isPrefixUnaryExpression(expected) ||
      ts.isPostfixUnaryExpression(expected)) &&
    actual.operator !== expected.operator
  )
    return false;
  const left = runtimeChildren(actual);
  const right = runtimeChildren(expected);
  if (left.length !== right.length) return false;
  if (left.length === 0) return actual.getText() === expected.getText();
  return left.every((child, i) => {
    const match = right[i];
    return !isNil(match) && sameRuntime(child, match);
  });
};

/**
 * withProvider・withContextがレシピへ回すpropsの名前。Arkの操作のprops（on*・value など）と
 * 重ならない名前に限ると、残りのpropsがそのままArkの部位へ渡ることが確かめられる。
 * レシピに別の名前を足したら、Arkのpropsと重ならないことを確かめてからここに足す。
 */
const STYLE_VARIANT_KEYS: readonly string[] = ['size', 'variant', 'focusStyle'];

/** スタイル付き部品の認定に使う実行時の構文を照合する。 */
export const matchesStyleContextSource = (source: ts.SourceFile) =>
  sameRuntime(source, styleContextSource);

type ButtonForwarding = 'legacy' | 'guarded';

const createButtonForwardingProof = (
  checker: ts.TypeChecker,
  restSymbol: ts.Symbol,
  refSymbol: ts.Symbol | undefined,
  loadingSymbol: ts.Symbol | undefined,
) => {
  const reads = new Set<ts.Expression>();
  const isReference = (node: ts.Node, symbol: ts.Symbol | undefined) =>
    !isNil(symbol) &&
    ts.isIdentifier(node) &&
    checker.getSymbolAtLocation(node) === symbol;

  const readsRest = (node: ts.Expression, property: string) => {
    const receiver = ts.isPropertyAccessExpression(node)
      ? node.name.text === property
        ? node.expression
        : undefined
      : ts.isElementAccessExpression(node) &&
          ts.isStringLiteral(node.argumentExpression) &&
          node.argumentExpression.text === property
        ? node.expression
        : undefined;
    if (isNil(receiver) || !isReference(receiver, restSymbol)) return false;
    reads.add(receiver);
    return true;
  };
  const whenLoading = (node: ts.Expression) =>
    ts.isConditionalExpression(node) &&
    isReference(node.condition, loadingSymbol)
      ? node
      : undefined;

  const isGuard = (expression: ts.Expression, methods: readonly string[]) => {
    if (!ts.isArrowFunction(expression) || expression.parameters.length !== 1)
      return false;
    const parameter = expression.parameters[0];
    if (
      isNil(parameter) ||
      !ts.isIdentifier(parameter.name) ||
      !isNil(parameter.initializer) ||
      !isNil(parameter.dotDotDotToken)
    )
      return false;
    const event = checker.getSymbolAtLocation(parameter.name);
    const body = expression.body;
    const calls = ts.isBlock(body)
      ? body.statements.map((statement) =>
          ts.isExpressionStatement(statement)
            ? statement.expression
            : undefined,
        )
      : [body];
    return (
      calls.length === methods.length &&
      calls.every(
        (call, i) =>
          !isNil(call) &&
          ts.isCallExpression(call) &&
          isNil(call.questionDotToken) &&
          call.arguments.length === 0 &&
          ts.isPropertyAccessExpression(call.expression) &&
          isNil(call.expression.questionDotToken) &&
          call.expression.name.text === methods[i] &&
          isReference(call.expression.expression, event),
      )
    );
  };

  const isAriaDisabled = (node: ts.Expression) => {
    const alias = ts.isIdentifier(node)
      ? checker.getSymbolAtLocation(node)?.valueDeclaration
      : undefined;
    const value =
      !isNil(alias) &&
      ts.isVariableDeclaration(alias) &&
      ts.isVariableDeclarationList(alias.parent) &&
      (alias.parent.flags & ts.NodeFlags.Const) !== 0 &&
      alias.getSourceFile() === node.getSourceFile()
        ? alias.initializer
        : node;
    const conditional = isNil(value) ? undefined : whenLoading(value);
    return (
      !isNil(conditional) &&
      conditional.whenTrue.kind === ts.SyntaxKind.TrueKeyword &&
      readsRest(conditional.whenFalse, 'aria-disabled')
    );
  };

  const verify = (opening: Opening, isSlot: boolean) => {
    const [spread, ...attributes] = opening.attributes.properties;
    if (
      isNil(spread) ||
      !ts.isJsxSpreadAttribute(spread) ||
      !isReference(spread.expression, restSymbol)
    )
      return undefined;
    reads.add(spread.expression);

    const seen = new Set<string>();
    for (const attribute of attributes) {
      if (!ts.isJsxAttribute(attribute) || !ts.isIdentifier(attribute.name))
        return undefined;
      const name = attribute.name.text;
      const initializer = attribute.initializer;
      const value =
        !isNil(initializer) && ts.isJsxExpression(initializer)
          ? initializer.expression
          : undefined;
      if (seen.has(name) || isNil(value)) return undefined;
      seen.add(name);
      if (name === 'ref' && isReference(value, refSymbol)) continue;
      if (
        name === 'disabled' &&
        ts.isBinaryExpression(value) &&
        value.operatorToken.kind === ts.SyntaxKind.BarBarToken &&
        isReference(value.left, loadingSymbol) &&
        readsRest(value.right, 'disabled')
      )
        continue;
      if (name === 'aria-disabled' && isAriaDisabled(value)) continue;
      const expected = isSlot ? 'onClickCapture' : 'onClick';
      const conditional = name === expected ? whenLoading(value) : undefined;
      if (
        isNil(conditional) ||
        !readsRest(conditional.whenFalse, expected) ||
        !isGuard(
          conditional.whenTrue,
          isSlot ? ['preventDefault', 'stopPropagation'] : ['preventDefault'],
        )
      )
        return undefined;
    }
    const guard = isSlot ? 'onClickCapture' : 'onClick';
    if (!seen.has('aria-disabled') && !seen.has(guard)) return 'legacy';
    return seen.has('aria-disabled') && seen.has(guard) && !seen.has('disabled')
      ? 'guarded'
      : undefined;
  };

  return { reads, readsRest, verify };
};

/** 既知ButtonだけをforwardRef・rest転送・本来のArk要素で検証する。 */
const isForwardedButton = (
  context: SourceContext,
  declaration: ts.VariableDeclaration,
): ButtonForwarding | false => {
  const checker = context.checker;
  const initial = declaration.initializer;
  if (isNil(initial) || !ts.isCallExpression(initial)) return false;
  const factory = importIdentity(context, initial.expression);
  const render = initial.arguments[0];
  if (
    factory?.moduleName !== 'react' ||
    factory.name !== 'forwardRef' ||
    isNil(render) ||
    !ts.isArrowFunction(render) ||
    !ts.isBlock(render.body)
  )
    return false;
  const parameter = render.parameters[0];
  if (isNil(parameter) || !ts.isIdentifier(parameter.name)) return false;
  const parameterSymbol = checker.getSymbolAtLocation(parameter.name);
  if (isNil(parameterSymbol)) return false;
  const objects = render.body.statements
    .flatMap((statement) =>
      ts.isVariableStatement(statement)
        ? [...statement.declarationList.declarations]
        : [],
    )
    .filter(
      ({ name, initializer, parent }) =>
        ts.isObjectBindingPattern(name) &&
        ts.isVariableDeclarationList(parent) &&
        (parent.flags & ts.NodeFlags.Const) !== 0 &&
        !isNil(initializer) &&
        checker.getSymbolAtLocation(initializer) === parameterSymbol,
    );
  const object = objects[0];
  if (
    objects.length !== 1 ||
    isNil(object) ||
    !ts.isObjectBindingPattern(object.name)
  )
    return false;
  const allowedExcluded = new Set([
    'loading',
    'loadingText',
    'prefix',
    'suffix',
    'children',
  ]);
  const rest = object.name.elements.find(
    ({ dotDotDotToken }) => !isNil(dotDotDotToken),
  );
  if (
    isNil(rest) ||
    !ts.isIdentifier(rest.name) ||
    object.name.elements.some((element) => {
      if (element === rest) return false;
      const name = element.propertyName ?? element.name;
      return !ts.isIdentifier(name) || !allowedExcluded.has(name.text);
    })
  )
    return false;
  const restSymbol = checker.getSymbolAtLocation(rest.name);
  const children = object.name.elements.find(
    (element) =>
      ts.isIdentifier(element.name) &&
      ts.isIdentifier(element.propertyName ?? element.name) &&
      (element.propertyName ?? element.name).getText() === 'children',
  );
  if (isNil(restSymbol) || isNil(children) || !ts.isIdentifier(children.name))
    return false;
  const childSymbol = checker.getSymbolAtLocation(children.name);
  if (isNil(childSymbol)) return false;
  const loading = object.name.elements.find(
    (element) =>
      ts.isIdentifier(element.name) &&
      ts.isIdentifier(element.propertyName ?? element.name) &&
      (element.propertyName ?? element.name).getText() === 'loading',
  );
  const loadingSymbol =
    !isNil(loading) && ts.isIdentifier(loading.name)
      ? checker.getSymbolAtLocation(loading.name)
      : undefined;
  const hasChildSlot = createChildSlotVerifier(
    checker,
    childSymbol,
    render.getSourceFile(),
    loadingSymbol,
  );

  const ref = render.parameters[1]?.name;
  const refSymbol = isNil(ref) ? undefined : checker.getSymbolAtLocation(ref);
  const proof = createButtonForwardingProof(
    checker,
    restSymbol,
    refSymbol,
    loadingSymbol,
  );
  const slotConditions = new Set<ts.IfStatement>();
  for (const statement of render.body.statements) {
    if (
      ts.isIfStatement(statement) &&
      proof.readsRest(statement.expression, 'asChild')
    )
      slotConditions.add(statement);
  }

  const returns = functionReturns(render.body);
  if (returns.length === 0) return false;
  const modes = new Set<ButtonForwarding>();
  let slotReturns = 0;
  let mainReturns = 0;
  for (const expression of returns) {
    const opening = openingOf(expression);
    if (isNil(opening) || !hasChildSlot(unwrapExpression(expression)))
      return false;
    const styled = checker.getSymbolAtLocation(
      opening.tagName,
    )?.valueDeclaration;
    if (
      isNil(styled) ||
      !ts.isVariableDeclaration(styled) ||
      !ts.isVariableDeclarationList(styled.parent) ||
      (styled.parent.flags & ts.NodeFlags.Const) === 0 ||
      styled.getSourceFile() !== declaration.getSourceFile() ||
      isNil(styled.initializer) ||
      !ts.isCallExpression(styled.initializer) ||
      !isGeneratedStyled(context, styled.initializer.expression)
    )
      return false;
    const target = styled.initializer.arguments[0];
    if (isNil(target)) return false;
    const ark = importIdentity(context, target);
    if (
      ark?.moduleName !== '@ark-ui/react/factory' ||
      ark.name !== 'ark.button'
    )
      return false;

    const returnStatement = expression.parent;
    const block = returnStatement.parent;
    const owner = ts.isBlock(block) ? block.parent : block;
    const isSlot =
      ts.isIfStatement(owner) &&
      isNil(owner.elseStatement) &&
      owner.thenStatement === (ts.isBlock(block) ? block : returnStatement) &&
      slotConditions.has(owner);
    const mode = proof.verify(opening, isSlot);
    if (isNil(mode)) return false;
    modes.add(mode);
    if (isSlot) slotReturns++;
    if (block === render.body) mainReturns++;
  }
  if (modes.size !== 1) return false;
  const guarded = modes.has('guarded');
  if (
    guarded &&
    (slotConditions.size !== 1 ||
      slotReturns !== 1 ||
      mainReturns !== 1 ||
      returns.length !== 2 ||
      !isNil(loading?.initializer))
  )
    return false;

  // 残余は検証済みの読み取りと転送にだけ使い、変更や別処理への引き渡しを拒否する。
  let cleanRest = true;
  const inspect = (node: ts.Node) => {
    if (
      ts.isIdentifier(node) &&
      node !== object.initializer &&
      node !== rest.name
    ) {
      const symbol = checker.getSymbolAtLocation(node);
      if (
        symbol === parameterSymbol ||
        (symbol === restSymbol && !proof.reads.has(node))
      )
        cleanRest = false;
    }
    if (cleanRest) ts.forEachChild(node, inspect);
  };
  inspect(render.body);
  return cleanRest && (guarded ? 'guarded' : 'legacy');
};

/** JSXとrender式の既知境界を、文字列だけの一致に頼らず認定する。 */
export const createSurfaceAdapters = (
  context: SourceContext,
  index: SourceIndex,
) => {
  const buttons = new WeakMap<
    ts.VariableDeclaration,
    ButtonForwarding | false
  >();
  const styleContexts = new WeakMap<ts.SourceFile, boolean>();
  const provenance = createDependencyProvenance(context, index);
  const isReactExport = (expression: ts.Expression, name: string) => {
    const identity = importIdentity(context, expression);
    return identity?.moduleName === 'react' && identity.name === name;
  };
  const contextProvider = createReactContextProviderVerifier(
    context,
    index,
    isReactExport,
  );
  const isSuspense = createReactSuspenseVerifier(context, isReactExport);
  const isStaticPandaClass = createStaticPandaClassVerifier(
    context,
    index,
    (symbol, declaration) =>
      safeQualifier(context.checker, symbol, declaration),
  );
  const isLinkButton = createLinkButtonVerifier(
    context,
    index,
    (expression) => isGeneratedStyled(context, expression),
    (expression) => {
      const identity = importIdentity(context, expression);
      return (
        identity?.moduleName === 'next/link' && identity.name === 'default'
      );
    },
  );
  const intrinsicTag = (name: string) => {
    const events =
      name === 'form'
        ? [...intrinsicEvents, ...formEvents]
        : name === 'a'
          ? [...intrinsicEvents, ...navigationEvents]
          : intrinsicEvents;
    return { id: `intrinsic:${name}`, events, rendersChildren: true };
  };
  const arkTag = (
    imported: ReturnType<typeof importIdentity>,
    slots: ReadonlySet<string> = arkSlots,
  ) => {
    if (
      imported?.packageName !== '@ark-ui/react' ||
      !slots.has(imported.name) ||
      (imported.name.startsWith('Switch.') &&
        imported.moduleName !== '@ark-ui/react/switch')
    )
      return undefined;
    return {
      id: `package:${imported.moduleName}#${imported.name}`,
      events: arkEvents.get(imported.name) ?? [],
      rendersChildren: ![
        'Switch.HiddenInput',
        'RadioGroup.ItemHiddenInput',
        'NumberInput.Input',
        'Select.HiddenSelect',
      ].includes(imported.name),
    };
  };
  // 固定のArk Drawer実装で描画とpresenceの由来を確認できた部位だけを追う。
  const drawerTag = (
    member: ts.Expression,
    imported: ReturnType<typeof importIdentity>,
  ) => {
    if (
      imported?.moduleName !== '@ark-ui/react/drawer' ||
      !ts.isPropertyAccessExpression(member) ||
      member.questionDotToken
    )
      return undefined;
    const file = drawerSlotFiles.get(imported.name);
    if (isNil(file)) return undefined;
    const checker = context.checker;
    const symbol = checker.getSymbolAtLocation(member.name);
    const resolved =
      !isNil(symbol) && symbol.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(symbol)
        : symbol;
    const declaration = resolved?.valueDeclaration;
    if (
      isNil(declaration) ||
      !ts.isVariableDeclaration(declaration) ||
      !ts.isIdentifier(declaration.name) ||
      declaration.name.text !== imported.name.replace('.', '')
    )
      return undefined;
    const path = normalizePath(declaration.getSourceFile().fileName);
    const stem = `/node_modules/@ark-ui/react/dist/components/drawer/${file}`;
    if (!(path.endsWith(`${stem}.d.ts`) || path.endsWith(`${stem}.d.cts`)))
      return undefined;
    return {
      id: `package:@ark-ui/react/drawer#${imported.name}`,
      events:
        imported.name === 'Drawer.Root'
          ? ([
              { name: 'onOpenChange', event: 'open-change' },
              exitCompleteEvent,
            ] satisfies EventProp[])
          : [],
      rendersChildren: true,
      drawerSlot: imported.name,
    };
  };
  // Ark の ark.div などは asChild でも子へ属性を合成するだけで、どちらでも子と渡した操作が描画される。
  const arkElementName = (imported: ReturnType<typeof importIdentity>) =>
    imported?.packageName === '@ark-ui/react'
      ? /^ark\.([a-z][a-z0-9]*)$/u.exec(imported.name)?.[1]
      : undefined;
  const elementName = (target: ts.Expression | undefined) => {
    if (isNil(target)) return undefined;
    if (ts.isStringLiteral(target))
      return /^[a-z][a-z0-9]*$/u.test(target.text) ? target.text : undefined;
    return arkElementName(importIdentity(context, target));
  };
  let writtenProperties: Map<ts.Symbol, Set<string>> | undefined;
  /** 部品に書き込まれたproperty名。defaultPropsなどで描画や操作を変えうる。 */
  const propertyWrites = (symbol: ts.Symbol) => {
    if (isNil(writtenProperties)) {
      const found = new Map<ts.Symbol, Set<string>>();
      const visit = (node: ts.Node) => {
        if (
          ts.isBinaryExpression(node) &&
          node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
          node.operatorToken.kind <= ts.SyntaxKind.LastAssignment &&
          ts.isPropertyAccessExpression(node.left)
        ) {
          const target = context.checker.getSymbolAtLocation(
            node.left.expression,
          );
          const owner =
            !isNil(target) && target.flags & ts.SymbolFlags.Alias
              ? context.checker.getAliasedSymbol(target)
              : target;
          if (!isNil(owner))
            found.set(
              owner,
              new Set([...(found.get(owner) ?? []), node.left.name.text]),
            );
        }
        ts.forEachChild(node, visit);
      };
      for (const { sourceFile } of context.files) visit(sourceFile);
      writtenProperties = found;
    }
    return writtenProperties.get(symbol) ?? new Set<string>();
  };
  const isLegacyButtonDeclaration = (declared: ts.VariableDeclaration) =>
    index.filePath(declared) === REPO_BUTTON_PATH &&
    ts.isIdentifier(declared.name) &&
    declared.name.text === 'Button';
  /** 生成レシピが除くキーは、確認済みのスタイル属性に限る。 */
  const hasStyleVariantKeys = (recipe: ts.Expression) => {
    const checker = context.checker;
    const symbol = checker.getSymbolAtLocation(recipe);
    if (isNil(symbol) || typeOnlyAlias(checker, symbol)) return false;
    const resolved =
      symbol.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(symbol)
        : symbol;
    const declaration = resolved.valueDeclaration;
    const path = isNil(declaration)
      ? undefined
      : provenance.generatedPath(declaration);
    if (
      !path?.startsWith('styled-system/recipes/') ||
      isProgramValueWritten(context, resolved) ||
      propertyWrites(resolved).size > 0
    )
      return false;
    const keys = checker.getTypeAtLocation(recipe).getProperty('variantKeys');
    if (isNil(keys)) return false;
    const element = checker.getIndexTypeOfType(
      checker.getTypeOfSymbolAtLocation(keys, recipe),
      ts.IndexKind.Number,
    );
    if (isNil(element)) return false;
    const types = element.isUnion() ? element.types : [element];
    return types.every(
      (type) =>
        type.isStringLiteral() && STYLE_VARIANT_KEYS.includes(type.value),
    );
  };
  /** createStyleContextから分割代入した関数で包まれたArk部位を取り出す。 */
  const styleContextTags = new WeakMap<
    ts.Declaration,
    ReturnType<typeof resolveStyleContextTag>
  >();
  const styleContextTag = (declared: ts.Declaration | undefined) => {
    if (isNil(declared)) return undefined;
    if (styleContextTags.has(declared)) return styleContextTags.get(declared);
    const tag = resolveStyleContextTag(declared);
    styleContextTags.set(declared, tag);
    return tag;
  };
  const resolveStyleContextTag = (declared: ts.Declaration | undefined) => {
    if (
      isNil(declared) ||
      !ts.isVariableDeclaration(declared) ||
      !ts.isIdentifier(declared.name) ||
      !ts.isVariableDeclarationList(declared.parent) ||
      (declared.parent.flags & ts.NodeFlags.Const) === 0
    )
      return undefined;
    const call = declared.initializer;
    if (
      isNil(call) ||
      !ts.isCallExpression(call) ||
      !isNil(call.questionDotToken) ||
      call.arguments.length !== 2 ||
      !ts.isIdentifier(call.expression)
    )
      return undefined;
    const [target, slot] = call.arguments;
    if (isNil(target) || isNil(slot) || !ts.isStringLiteral(slot))
      return undefined;
    const ark = arkTag(importIdentity(context, target));
    if (isNil(ark)) return undefined;
    const checker = context.checker;
    const symbol = checker.getSymbolAtLocation(declared.name);
    if (
      isNil(symbol) ||
      isProgramValueWritten(context, symbol) ||
      [...propertyWrites(symbol)].some((name) => name !== 'displayName')
    )
      return undefined;
    const wrapper = checker.getSymbolAtLocation(call.expression);
    const binding = wrapper?.valueDeclaration;
    if (
      isNil(wrapper) ||
      isProgramValueWritten(context, wrapper) ||
      isNil(binding) ||
      !ts.isBindingElement(binding) ||
      !ts.isObjectBindingPattern(binding.parent) ||
      !isNil(binding.dotDotDotToken) ||
      !isNil(binding.initializer) ||
      !['withProvider', 'withContext'].includes(
        (binding.propertyName ?? binding.name).getText(),
      )
    )
      return undefined;
    const factoryBinding = binding.parent.parent;
    if (
      !ts.isVariableDeclaration(factoryBinding) ||
      !ts.isVariableDeclarationList(factoryBinding.parent) ||
      (factoryBinding.parent.flags & ts.NodeFlags.Const) === 0
    )
      return undefined;
    const factory = factoryBinding.initializer;
    if (
      isNil(factory) ||
      !ts.isCallExpression(factory) ||
      !isNil(factory.questionDotToken) ||
      factory.arguments.length !== 1 ||
      !ts.isIdentifier(factory.expression)
    )
      return undefined;
    const factorySymbol = checker.getSymbolAtLocation(factory.expression);
    if (
      isNil(factorySymbol) ||
      typeOnlyAlias(checker, factorySymbol) ||
      isProgramValueWritten(context, factorySymbol)
    )
      return undefined;
    const origin =
      factorySymbol.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(factorySymbol).valueDeclaration
        : factorySymbol.valueDeclaration;
    if (
      isNil(origin) ||
      !ts.isVariableDeclaration(origin) ||
      !ts.isIdentifier(origin.name) ||
      origin.name.text !== 'createStyleContext' ||
      index.filePath(origin) !== 'src/lib/create-style-context.tsx'
    )
      return undefined;
    const source = origin.getSourceFile();
    const verified =
      styleContexts.get(source) ??
      (matchesStyleContextSource(source) &&
        source.statements.some(
          (statement) =>
            ts.isImportDeclaration(statement) &&
            !isNil(statement.importClause?.namedBindings) &&
            ts.isNamedImports(statement.importClause.namedBindings) &&
            statement.importClause.namedBindings.elements
              .filter((item) => !item.isTypeOnly)
              .every((item) => isReactExport(item.name, item.name.text)),
        ));
    styleContexts.set(source, verified);
    const recipe = factory.arguments[0];
    return verified && !isNil(recipe) && hasStyleVariantKeys(recipe)
      ? ark
      : undefined;
  };
  /** ReactのforwardRefに渡した、自作constの同期renderだけを取り出す。 */
  const forwardRef = (opening: Opening) => {
    const name = opening.tagName;
    if (!ts.isIdentifier(name)) return undefined;
    const checker = context.checker;
    let symbol = checker.getSymbolAtLocation(name);
    const seen = new Set<ts.Symbol>();
    while (!isNil(symbol) && symbol.flags & ts.SymbolFlags.Alias) {
      if (
        seen.has(symbol) ||
        symbol.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)
      )
        return undefined;
      seen.add(symbol);
      symbol = checker.getImmediateAliasedSymbol(symbol);
    }
    const declared = symbol?.valueDeclaration;
    if (
      isNil(symbol) ||
      isNil(declared) ||
      !ts.isVariableDeclaration(declared) ||
      !ts.isIdentifier(declared.name) ||
      !ts.isVariableDeclarationList(declared.parent) ||
      !(declared.parent.flags & ts.NodeFlags.Const) ||
      !ts.isVariableStatement(declared.parent.parent) ||
      !ts.isSourceFile(declared.parent.parent.parent) ||
      [...propertyWrites(symbol)].some((name) => name !== 'displayName')
    )
      return undefined;
    const path = index.filePath(declared);
    const call = declared.initializer;
    // 既存Buttonの操作とloading/asChildの判定、site IDは専用adapterで維持する。
    if (
      isNil(path) ||
      isLegacyButtonDeclaration(declared) ||
      isNil(call) ||
      !ts.isCallExpression(call) ||
      !isNil(call.questionDotToken) ||
      call.arguments.length !== 1
    )
      return undefined;
    const factory = importIdentity(context, call.expression);
    const render = call.arguments[0];
    if (
      factory?.moduleName !== 'react' ||
      !['forwardRef', 'default.forwardRef'].includes(factory.name) ||
      isNil(render) ||
      (!ts.isArrowFunction(render) && !ts.isFunctionExpression(render)) ||
      render.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
      ) ||
      (ts.isFunctionExpression(render) && !isNil(render.asteriskToken))
    )
      return undefined;
    return {
      id: `export:${path}#${declared.name.text}`,
      node: render,
      isForwardRef: true,
    };
  };
  /** PandaCSS の styled で Ark の要素または要素名を包んだ部品を、その要素として扱う。 */
  const styledElementTag = (declared: ts.Declaration | undefined) => {
    if (
      isNil(declared) ||
      !ts.isVariableDeclaration(declared) ||
      !ts.isIdentifier(declared.name) ||
      !ts.isVariableDeclarationList(declared.parent) ||
      (declared.parent.flags & ts.NodeFlags.Const) === 0
    )
      return undefined;
    const path = index.filePath(declared);
    const call = declared.initializer;
    if (
      isNil(path) ||
      isNil(call) ||
      !ts.isCallExpression(call) ||
      call.arguments.some(ts.isSpreadElement) ||
      !isGeneratedStyled(context, call.expression)
    )
      return undefined;
    const element = elementName(call.arguments[0]);
    const symbol = context.checker.getSymbolAtLocation(declared.name);
    if (
      isNil(element) ||
      isNil(symbol) ||
      [...propertyWrites(symbol)].some((name) => name !== 'displayName')
    )
      return undefined;
    return {
      id: `styled:${path}#${declared.name.text}`,
      events: intrinsicTag(element).events,
      rendersChildren: true,
    };
  };
  const tag = (opening: Opening) => {
    const name = opening.tagName;
    if (ts.isIdentifier(name) && /^[a-z]/u.test(name.text))
      return intrinsicTag(name.text);
    if (ts.isJsxNamespacedName(name)) return undefined;
    const checker = context.checker;
    const symbol = checker.getSymbolAtLocation(name);
    const declared =
      !isNil(symbol) && symbol.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(symbol).valueDeclaration
        : symbol?.valueDeclaration;
    if (
      !isNil(declared) &&
      ts.isVariableDeclaration(declared) &&
      isLegacyButtonDeclaration(declared)
    ) {
      const known =
        buttons.get(declared) ?? isForwardedButton(context, declared);
      buttons.set(declared, known);
      if (known)
        return {
          id: `export:${REPO_BUTTON_PATH}#Button`,
          events: intrinsicEvents,
          rendersChildren: false,
          isButton: true,
          suppressesClickWhileLoading: known === 'guarded',
        };
    }
    const styled = styledElementTag(declared);
    if (!isNil(styled)) return styled;
    const styleContext = typeOnlyAlias(checker, symbol)
      ? undefined
      : styleContextTag(declared);
    if (!isNil(styleContext)) return styleContext;
    if (isLinkButton(opening, declared))
      return {
        id: `export:${LINK_BUTTON_PATH}#LinkButton`,
        events: navigationEvents,
        rendersChildren: true,
        isStyledLinkButton: true,
      };
    const provider = contextProvider(opening);
    if (!isNil(provider) && !isNil(contextValueAttribute(opening)))
      return {
        id: provider,
        events: [],
        rendersChildren: true,
      };
    if (isSuspense(opening))
      return {
        id: 'package:react#Suspense',
        events: [],
        isSuspense: true,
        rendersChildren: true,
      };
    const imported = importIdentity(context, name);
    if (
      imported?.moduleName === 'react-hook-form' &&
      imported.name === 'Controller' &&
      ts.isIdentifier(name) &&
      symbol?.declarations?.some(ts.isImportSpecifier)
    )
      return {
        id: 'package:react-hook-form#Controller',
        events: [],
        rendersChildren: false,
        isFormController: true,
      };
    if (
      imported?.moduleName === '@phosphor-icons/react/ssr' &&
      isDecorativePhosphorIcon(
        checker,
        opening,
        imported.name,
        symbol?.declarations?.[0],
        declared,
        isStaticPandaClass,
      )
    )
      return {
        id: `package:@phosphor-icons/react/ssr#${imported.name}`,
        events: [],
        rendersChildren: false,
      };
    if (imported?.moduleName === 'next/link' && imported.name === 'default')
      return {
        id: 'package:next/link#default',
        events: nextLinkEvents,
        rendersChildren: true,
      };
    if (
      !isNil(imported) &&
      ['next/image', 'next/script'].includes(imported.moduleName) &&
      imported.name === 'default'
    )
      return {
        id: `package:${imported.moduleName}#default`,
        events: [],
        rendersChildren: false,
        isPassiveNext: true,
      };
    if (
      (imported?.moduleName === 'react-hook-form' &&
        imported.name === 'FormProvider') ||
      (imported?.moduleName === 'jotai' && imported.name === 'Provider')
    )
      return {
        id: `package:${imported.moduleName}#${imported.name}`,
        events: [],
        rendersChildren: true,
      };
    if (
      imported?.moduleName === '@dnd-kit/react' &&
      imported.name === 'DragDropProvider'
    )
      return {
        id: 'package:@dnd-kit/react#DragDropProvider',
        events: dragEvents,
        rendersChildren: true,
      };
    const ark = arkTag(imported);
    if (!isNil(ark)) return ark;
    const element = arkElementName(imported);
    if (!isNil(element) && !isNil(imported))
      return {
        id: `package:${imported.moduleName}#${imported.name}`,
        events: intrinsicTag(element).events,
        rendersChildren: true,
      };
    return drawerTag(name, imported);
  };
  const portalChild = (call: ts.CallExpression) => {
    const imported = importIdentity(context, call.expression);
    return imported?.moduleName === 'react-dom' &&
      imported.name === 'createPortal'
      ? call.arguments[0]
      : undefined;
  };
  return {
    tag,
    forwardRef,
    intrinsicTag,
    portalChild,
    conditionalArkTag: (expression: ts.Expression) => {
      const member = unwrapExpression(expression);
      if (!ts.isPropertyAccessExpression(member) || member.questionDotToken)
        return undefined;
      const imported = importIdentity(context, member);
      const drawer = drawerTag(member, imported);
      return !isNil(drawer) && conditionalDrawerSlots.has(drawer.drawerSlot)
        ? drawer
        : arkTag(imported, conditionalDialogSlots);
    },
  };
};

export { exitCompleteEvent, functionReturns };
export type { EventProp, Opening };
