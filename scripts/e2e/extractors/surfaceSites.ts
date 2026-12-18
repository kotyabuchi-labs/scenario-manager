import { isNil } from 'ramda';
import ts from 'typescript';

import { createDiagnosticAnchors } from '../diagnosticAnchors';
import { createSurfaceLocator } from './surfaceLocator';

import { createHash } from 'node:crypto';

import type { SourceIndex } from '../sourceIndex';
import type {
  SurfaceDiagnostic,
  SurfaceEntry,
  SurfaceEvent,
  SurfaceSite,
} from '../surfaceSchema';
import type { Opening } from './surfaceAdapters';
import type { Frame } from './surfaceTypes';

type Scope = { entry: SurfaceEntry; frame: Frame };
type Encounter = { scope: Scope; node: ts.Node; code: string; message: string };

const compare = (left: string, right: string) =>
  left < right ? -1 : left > right ? 1 : 0;
const scopeKey = (scope: Scope) =>
  JSON.stringify([scope.entry, scope.frame.mountSiteIds]);

/** JSXの属性の固定値を読む。固定値でなければundefined。 */
const literalAttribute = (attribute: ts.JsxAttributeLike) => {
  if (!ts.isJsxAttribute(attribute) || !ts.isIdentifier(attribute.name))
    return undefined;
  const value = attribute.initializer;
  const literal =
    !isNil(value) && ts.isJsxExpression(value) ? value.expression : value;
  return !isNil(literal) &&
    (ts.isStringLiteralLike(literal) || ts.isNumericLiteral(literal))
    ? { name: attribute.name.text, value: literal.text }
    : undefined;
};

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

/** siteの種類。同じノードが登録する別のsite（mountと操作など）を分ける。 */
const siteSignature = (tag: string, details: SiteDetails) =>
  JSON.stringify([tag, details]);

/** ノードのソース上の位置。productとstoryでProgramが違っても同じノードを指す。 */
const sourceKey = (node: ts.Node) =>
  `${node.getSourceFile().fileName}:${node.getStart()}`;

/** 区別を引く鍵。位置とsiteの種類の組。 */
const discriminatorKey = (node: ts.Node, signature: string) =>
  JSON.stringify([sourceKey(node), signature]);

type SiteDetails =
  | { kind: 'mount' }
  | { kind: 'interaction'; event: SurfaceEvent };
/** 1回目の探索で同じIDになったsiteのノードの組。 */
type SiteCollision = {
  id: string;
  signature: string;
  nodes: readonly ts.Node[];
};
/** 位置とsiteの種類から、locatorへ足す区別を引く表。 */
type SiteDiscriminators = ReadonlyMap<string, string>;

/**
 * 同じIDになったsiteのノードの組ごとに、locatorへ足す区別を決める。
 * productとstoryの衝突を合わせて1回だけ決め、両方の探索に同じ表を渡す（たどり着いたノードの違いで区別がずれないように）。
 * どのノードにもあり、すべて違う、意味を表す属性の固定値があればその値を使う。無ければソースの順番を使う。
 * 属性の値は、その属性が兄弟の間で違うままである限り、兄弟が増えてもずれない。
 */
export const siteDiscriminators = (
  collisions: readonly SiteCollision[],
): SiteDiscriminators => {
  const groups = new Map<
    string,
    { signature: string; nodes: Map<string, ts.Node> }
  >();
  for (const { id, signature, nodes } of collisions) {
    const group = groups.get(id) ?? { signature, nodes: new Map() };
    for (const node of nodes) group.nodes.set(sourceKey(node), node);
    groups.set(id, group);
  }
  const discriminators = new Map<string, string>();
  for (const { signature, nodes: members } of groups.values()) {
    const nodes = [...members.entries()]
      .sort(([left], [right]) => compare(left, right))
      .map(([, node]) => node);
    const attributes = nodes.map((node) =>
      ts.isJsxOpeningLikeElement(node)
        ? new Map(
            node.attributes.properties
              .map(literalAttribute)
              .filter((item) => !isNil(item))
              .map(({ name, value }) => [name, value]),
          )
        : new Map<string, string>(),
    );
    const name = DISCRIMINATING_ATTRIBUTES.find((candidate) => {
      const values = attributes.map((values) => values.get(candidate));
      return (
        values.every((value) => !isNil(value)) &&
        new Set(values).size === values.length
      );
    });
    for (const [index, node] of nodes.entries())
      discriminators.set(
        discriminatorKey(node, signature),
        isNil(name)
          ? `nth:${index}`
          : `attr:${name}=${attributes[index]?.get(name)}`,
      );
  }
  return discriminators;
};

/** siteの同形衝突とmount単位の診断を、構文位置の証拠とともに保存する。 */
export const createSurfaceSites = (
  index: SourceIndex,
  tagId: (opening: Opening) => string,
  discriminators: SiteDiscriminators,
) => {
  const { locator, tagLocator } = createSurfaceLocator(tagId);
  const sites = new Map<
    string,
    {
      site: SurfaceSite;
      signature: string;
      occurrences: Map<ts.Node, Map<string, Scope>>;
    }
  >();
  const pending = new Map<ts.Node, Map<string, Encounter>>();

  const diagnose = (
    scope: Scope,
    node: ts.Node,
    code: string,
    message: string,
  ) => {
    const previous = pending.get(node) ?? new Map<string, Encounter>();
    previous.set(JSON.stringify([scopeKey(scope), code]), {
      scope,
      node,
      code,
      message,
    });
    pending.set(node, previous);
  };
  const registerSite = (
    scope: Scope,
    node: ts.Node,
    tag: string,
    details: SiteDetails,
    position = node,
    keys: string[] = [],
  ) => {
    const ownerId = scope.frame.ownerId;
    const signature = siteSignature(tag, details);
    const discriminator = discriminators.get(discriminatorKey(node, signature));
    const path = [
      ...locator(node),
      ...keys,
      ...(isNil(discriminator) ? [] : [discriminator]),
    ];
    const digest = createHash('sha256')
      .update(JSON.stringify([ownerId, tag, path, details]))
      .digest('hex');
    const id = `surface-site:${digest}`;
    const element = ts.isJsxOpeningElement(node) ? node.parent : node;
    const startLine = index.location(element).line;
    const endLine =
      element
        .getSourceFile()
        .getLineAndCharacterOfPosition(element.getEnd() - 1).line + 1;
    const site: SurfaceSite = {
      id,
      ownerId,
      tag,
      locator: path,
      source: { ...index.location(position), startLine, endLine },
      ...details,
    };
    const existing = sites.get(id) ?? {
      site,
      signature,
      occurrences: new Map<ts.Node, Map<string, Scope>>(),
    };
    const scopes = existing.occurrences.get(node) ?? new Map<string, Scope>();
    scopes.set(scopeKey(scope), scope);
    existing.occurrences.set(node, scopes);
    sites.set(id, existing);
    return site;
  };
  const finish = (interactionSites: ReadonlySet<string>) => {
    const relevant = new Set(interactionSites);
    for (const encounters of pending.values())
      for (const { scope } of encounters.values())
        for (const id of scope.frame.mountSiteIds) relevant.add(id);

    const ambiguous = new Set<string>();
    const collisions: SiteCollision[] = [];
    for (const [id, { signature, occurrences }] of sites) {
      if (occurrences.size === 1) continue;
      // 区別を足した2回目でも残る衝突は、ここで曖昧として捨て、操作に届くものは診断に出す。
      ambiguous.add(id);
      collisions.push({ id, signature, nodes: [...occurrences.keys()] });
      // 操作や未解決の描画に到達しないmount同士は、操作の証拠を曖昧にしない。
      if (!relevant.has(id)) continue;
      for (const [node, scopes] of occurrences)
        for (const scope of scopes.values())
          diagnose(
            scope,
            node,
            'SURFACE_SITE_AMBIGUOUS',
            '同じ描画位置を区別できる安定識別子がありません。',
          );
    }
    const anchor = createDiagnosticAnchors(index);
    const encounters = [...pending.values()]
      .flatMap((values) => [...values.values()])
      .map((item) => ({ ...item, source: index.location(item.node) }))
      .sort(
        (a, b) =>
          compare(a.source.file, b.source.file) ||
          a.source.line - b.source.line ||
          a.source.column - b.source.column ||
          compare(a.code, b.code),
      );
    const diagnostics = new Map<string, SurfaceDiagnostic>();
    for (const { scope, node, source, code, message } of encounters) {
      const mounts = scope.frame.mountSiteIds;
      const boundary = mounts.findIndex((id) => ambiguous.has(id));
      // 不確かなmount以後のIDは証拠にせず、確定済みprefixと発生箇所を残す。
      const mountSiteIds =
        boundary < 0 ? [...mounts] : mounts.slice(0, boundary);
      const item = {
        entry: scope.entry,
        source,
        code,
        message,
        anchor: anchor(node, code),
        mountSiteIds,
      };
      diagnostics.set(
        JSON.stringify([item.entry, mountSiteIds, code, item.anchor]),
        item,
      );
    }
    return {
      sites: [...sites.values()]
        .map(({ site }) => site)
        .filter(({ id }) => !ambiguous.has(id)),
      diagnostics: [...diagnostics.values()],
      ambiguous,
      collisions,
    };
  };
  return { diagnose, registerSite, tagLocator, finish };
};

export type { SiteCollision, SiteDiscriminators };
