import { isNil } from 'ramda';
import ts from 'typescript';

import { createSurfaceLocator } from './surfaceLocator';

/**
 * 兄弟を区別する属性。意味を表し、見た目の調整では変わらないものに限る
 * （width・size・className などを使うと、見た目を直すだけでIDが変わる）。
 * id・key・name・data-testid は、すでにlocatorに入っている。
 */
const DISCRIMINATING_ATTRIBUTES: readonly string[] = [
  'aria-label',
  'href',
  'label',
  'placeholder',
  'title',
];

/** JSXの属性の固定値を読む。固定値でなければundefined。 */
const literalAttribute = (attribute: ts.JsxAttributeLike) => {
  if (!ts.isJsxAttribute(attribute) || !ts.isIdentifier(attribute.name))
    return undefined;
  const value = attribute.initializer;
  const literal =
    !isNil(value) && ts.isJsxExpression(value) ? value.expression : value;
  if (isNil(literal)) return undefined;
  if (ts.isStringLiteralLike(literal) || ts.isNumericLiteral(literal))
    return { name: attribute.name.text, value: literal.text };
  if (literal.kind === ts.SyntaxKind.TrueKeyword)
    return { name: attribute.name.text, value: 'true' };
  return undefined;
};

const attributesOf = (opening: ts.JsxOpeningLikeElement) =>
  new Map(
    opening.attributes.properties
      .map(literalAttribute)
      .filter((item) => !isNil(item))
      .map(({ name, value }) => [name, value]),
  );

/**
 * 子の固定の文字を読む。アクセシブル名になる文字なので、E2Eが役割と名前で探す手がかりと同じになる。
 * aria-hidden の子は読み上げられないので使わない。式の値は使わず、ソースに書いた文字だけを集める。
 */
const childText = (node: ts.Node): string[] => {
  if (ts.isJsxText(node)) {
    const text = node.text.replace(/\s+/g, ' ').trim();
    return text === '' ? [] : [text];
  }
  if (ts.isJsxExpression(node))
    return !isNil(node.expression) && ts.isStringLiteralLike(node.expression)
      ? [node.expression.text]
      : [];
  if (ts.isJsxElement(node)) {
    if (attributesOf(node.openingElement).get('aria-hidden') === 'true')
      return [];
    return node.children.flatMap(childText);
  }
  if (ts.isJsxFragment(node)) return node.children.flatMap(childText);
  return [];
};

/**
 * 要素を属性（slot）に渡しているとき、その属性を持つ要素。
 * `<Input id="a" suffix={<button/>} />` の button なら Input。locatorはslot名までしか持たないので、持ち主で見分ける。
 */
const slotOwner = (node: ts.Node) => {
  for (let current = node.parent; !isNil(current); current = current.parent) {
    if (ts.isFunctionLike(current)) return undefined;
    if (ts.isJsxAttributes(current)) return current.parent;
  }
  return undefined;
};

/** 区別の候補。意味を表す属性、子の文字、slotの持ち主の順に試す。 */
const labelsOf = (
  node: ts.Node,
  ownerOf: (owner: ts.JsxOpeningLikeElement) => string,
): ReadonlyMap<string, string> => {
  if (!ts.isJsxOpeningLikeElement(node)) return new Map();
  const element = ts.isJsxElement(node.parent) ? node.parent : undefined;
  const attributes = attributesOf(node);
  const labels = new Map<string, string>();
  for (const name of DISCRIMINATING_ATTRIBUTES) {
    const value = attributes.get(name);
    if (!isNil(value)) labels.set(`attr:${name}`, value);
  }
  const text = isNil(element) ? [] : element.children.flatMap(childText);
  if (text.length > 0) labels.set('text', text.join(' '));
  const owner = slotOwner(node);
  if (!isNil(owner)) labels.set('owner', ownerOf(owner));
  return labels;
};
/** locatorへ足す区別の書き方。 */
const label = (name: string, value: string) =>
  name === 'text' || name === 'owner' ? `${name}:${value}` : `${name}=${value}`;
const LABEL_ORDER = [
  ...DISCRIMINATING_ATTRIBUTES.map((name) => `attr:${name}`),
  'text',
  'owner',
];

/** .map の callback の中で key 属性に書いた式。 */
const keyText = (call: ts.CallExpression) => {
  const keys: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isJsxAttribute(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'key'
    )
      keys.push(node.initializer?.getText() ?? '');
    ts.forEachChild(node, visit);
  };
  for (const argument of call.arguments) visit(argument);
  return keys.join(',');
};

/** 配列の .map の呼び出し。 */
const isMapCall = (node: ts.Node): node is ts.CallExpression =>
  ts.isCallExpression(node) &&
  ts.isPropertyAccessExpression(node.expression) &&
  node.expression.name.text === 'map';

/**
 * 区別の組を作る対象。JSXの要素と、配列の .map の呼び出し。
 * .map は、探索と同じ配列の読み取り（mapIdentity）で、tag と key の作り方が同じものだけを組にする。
 * 読み取れない .map は、その場の配列かどうかと key の書き方で組にする。
 */
const siteNodeKind = (
  node: ts.Node,
  mapIdentity: (call: ts.CallExpression) => string | undefined,
) => {
  if (ts.isJsxOpeningLikeElement(node)) return `jsx:${node.tagName.getText()}`;
  if (!isMapCall(node)) return undefined;
  const identity = mapIdentity(node);
  if (!isNil(identity)) return `call:map:${identity}`;
  return `call:map:${ts.isPropertyAccessExpression(node.expression) && ts.isArrayLiteralExpression(node.expression.expression) ? 'literal' : 'reference'}:${keyText(node)}`;
};

/** ファイルの中の位置。.map の入れ子は始まりが同じなので、終わりも使う。 */
const positionKey = (node: ts.Node) => `${node.getStart()}:${node.getEnd()}`;

/**
 * siteのIDを分ける関数の並び。owner（最も外側の関数）と、囲む .map の callback。
 * locatorは最も近い関数で止まるが、探索で別のIDになるのは、囲む .map の位置がkeysに入る callback だけ。
 * render prop などほかの関数の中の要素は、同じownerの下で同じIDになりうるので、同じ組に入れる。
 */
const siteScope = (node: ts.Node) => {
  const scope: number[] = [];
  let owner: ts.Node = node.getSourceFile();
  for (let current = node.parent; !isNil(current); current = current.parent) {
    if (!ts.isFunctionLike(current)) continue;
    owner = current;
    if (isMapCall(current.parent)) scope.unshift(current.pos);
  }
  return [owner.pos, ...scope];
};

/**
 * 同じsiteのIDになりうる構文上のノードの組に、locatorへ足す区別を決める。
 * 探索がどこへ届くかに依らず構文だけで決めるので、propsの値や product と story の違いで番号がずれない。
 * 組の鍵は、owner と囲む .map の callback・構文上のタグ・locator・識別の属性。探索中のframeから決まる材料
 * （.map の要素のkey、forwardRef、slot名）の違いは組に入らないので、構文で別の組でも探索で同じIDになるものは、
 * 呼び出し側で曖昧として扱う。
 */
export const createSiteDiscriminators = (
  mapIdentity: (call: ts.CallExpression) => string | undefined,
) => {
  const { locator, tagLocator } = createSurfaceLocator((opening) =>
    opening.tagName.getText(),
  );
  const files = new WeakMap<ts.SourceFile, Map<string, readonly ts.Node[]>>();
  const cache = new WeakMap<ts.Node, Map<string, string | undefined>>();

  const groupKey = (node: ts.Node, kind: string) =>
    JSON.stringify([
      siteScope(node),
      kind,
      locator(node),
      ts.isJsxOpeningLikeElement(node) ? tagLocator(node) : [],
    ]);

  /** ファイルの中のノードを組の鍵ごとに集め、2件以上の組に入るノードだけを位置で引けるようにする。 */
  const build = (file: ts.SourceFile) => {
    const groups = new Map<string, ts.Node[]>();
    const visit = (node: ts.Node) => {
      const kind = siteNodeKind(node, mapIdentity);
      if (!isNil(kind)) {
        const key = groupKey(node, kind);
        const group = groups.get(key) ?? [];
        group.push(node);
        groups.set(key, group);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
    const members = new Map<string, readonly ts.Node[]>();
    for (const group of groups.values())
      if (group.length >= 2)
        for (const node of group) members.set(positionKey(node), group);
    return members;
  };

  /** 組のノードの区別を決める。位置は数値で比べる（文字列で比べると、桁の変わり目で順番が入れ替わる）。 */
  const discriminate = (group: readonly ts.Node[]) => {
    const nodes = [...group].sort(
      (left, right) => left.getStart() - right.getStart(),
    );
    const labels = nodes.map((node) =>
      labelsOf(node, (owner) => tagLocator(owner).join(' ')),
    );
    const name = LABEL_ORDER.find((candidate) => {
      const values = labels.map((label) => label.get(candidate));
      return (
        values.every((value) => !isNil(value)) &&
        new Set(values).size === values.length
      );
    });
    return new Map(
      nodes.map((node, index) => {
        const value = isNil(name) ? undefined : labels[index]?.get(name);
        return [
          node,
          isNil(name) || isNil(value) ? `nth:${index}` : label(name, value),
        ] as const;
      }),
    );
  };

  /** イベントの属性を渡しうる要素。同名の属性か、spread を持つもの。 */
  const mayReceive = (node: ts.Node, eventAttribute: string) =>
    ts.isJsxOpeningLikeElement(node) &&
    node.attributes.properties.some(
      (attribute) =>
        ts.isJsxSpreadAttribute(attribute) ||
        (ts.isIdentifier(attribute.name) &&
          attribute.name.text === eventAttribute),
    );

  /**
   * ノードに付く区別。組に入らないノードはundefined。
   * 操作のsiteは、そのイベントの属性を渡しうる双子とだけ衝突するので、それらだけで組にする
   * （`<Button onClick/>` と `<Button type="submit"/>` の操作のsiteには区別を付けない）。
   */
  return (node: ts.Node, eventAttribute?: string) => {
    const scope = eventAttribute ?? '';
    const known = cache.get(node);
    if (known?.has(scope)) return known.get(scope);
    const remember = (
      members: readonly ts.Node[],
      table?: ReadonlyMap<ts.Node, string>,
    ) => {
      for (const member of members) {
        const entries =
          cache.get(member) ?? new Map<string, string | undefined>();
        entries.set(scope, table?.get(member));
        cache.set(member, entries);
      }
    };
    if (isNil(siteNodeKind(node, mapIdentity))) {
      remember([node]);
      return undefined;
    }
    const file = node.getSourceFile();
    const members = files.get(file) ?? build(file);
    files.set(file, members);
    const group = (members.get(positionKey(node)) ?? []).filter(
      (member) => isNil(eventAttribute) || mayReceive(member, eventAttribute),
    );
    if (group.length < 2) {
      remember([node]);
      return undefined;
    }
    remember(group, discriminate(group));
    return cache.get(node)?.get(scope);
  };
};
