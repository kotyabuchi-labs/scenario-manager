// ビュワーに渡すデータの組み立てのうち、ファイルや gh に触れない部分。
// 機能ごとの束ね方・テストの結び付きの判定・件数・Issue との対応付け・判断のつながりを決める。

import { isNil } from 'ramda';

type BlockItem = { id: string; section: string; line: number } & {
  [key: string]: unknown;
};
type DocEntry = {
  file: string;
  title: string;
  feature: string;
  status: string | null;
  mock: string | null;
  plan: string | null;
  format: 'new' | 'old';
  markdown: string;
  criteria: BlockItem[];
  decisions: BlockItem[];
};
type IssueSummary = {
  number: number;
  title: string;
  state: string;
  url: string;
  labels: string[];
};
type IssueSource = { number: number; body: string };

/**
 * テストとの結び付きの状態。品質ゲート（criteriaCoverage.ts の evaluateCriteriaCoverage）が数える結び付けと、
 * 不足の一覧（criteria-pending/）を突き合わせて決める。
 * - linked: ゲートが数える結び付けがある
 * - pending: 数える結び付けが無く、不足の一覧に載っている
 * - gap: 不足の一覧と食い違う（数えないのに載っていない、数えるのに載っている）。ゲートで止まる
 * - none: active でない（planned・retired）
 */
type TestState = 'linked' | 'pending' | 'gap' | 'none';

/** 文字列を、そのままの文字として正規表現に埋め込める形にする */
export const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const stemOf = (file: string) =>
  file
    .replace(/^.*\//, '')
    .replace(/^requirements-/, '')
    .replace(/\.md$/, '');

/**
 * 文書の機能。新形式は ID の先頭（`sessions.list.…` なら sessions）、
 * 旧形式はファイル名の先頭の語で決める（ID の規則が {機能} をファイル名にそろえるため）。
 */
export const featureOfDoc = (
  doc: Pick<DocEntry, 'file' | 'criteria' | 'decisions'>,
) => {
  const first = [...doc.criteria, ...doc.decisions][0];
  if (!isNil(first)) return first.id.split('.')[0] ?? first.id;
  const stem = stemOf(doc.file);
  return stem.split('-')[0] ?? stem;
};

/** 旧形式の文書の機能を、新形式の機能名（複数形）に寄せる。scenario → scenarios、session → sessions。 */
export const alignFeatures = <T extends Pick<DocEntry, 'feature' | 'format'>>(
  docs: T[],
): T[] => {
  const known = new Set(
    docs.filter((d) => d.format === 'new').map((d) => d.feature),
  );
  return docs.map((d) =>
    d.format === 'old' && !known.has(d.feature) && known.has(`${d.feature}s`)
      ? { ...d, feature: `${d.feature}s` }
      : d,
  );
};

type LinkSources = {
  /** ゲートが数える結び付けのある active な criteria */
  counted: ReadonlySet<string>;
  /** criteria-pending/ の ID と、common-criteria-pending.json に入口が残る共通要件の ID */
  pending: ReadonlySet<string>;
};

/** criteria 1件のテストとの結び付きの状態。 */
export const testStateOf = (
  criterion: Pick<BlockItem, 'id'> & { status?: unknown },
  { counted, pending }: LinkSources,
): TestState => {
  if (criterion.status !== 'active') return 'none';
  const isCounted = counted.has(criterion.id);
  if (isCounted === pending.has(criterion.id)) return 'gap';
  return isCounted ? 'linked' : 'pending';
};

type Counts = { active: number; linked: number; pending: number; gap: number };

const emptyCounts = (): Counts => ({
  active: 0,
  linked: 0,
  pending: 0,
  gap: 0,
});

/** criteria ごとの結び付きの状態と、文書・機能ごとの件数（active のみ数える）。 */
export const buildCoverage = (
  docs: Pick<DocEntry, 'file' | 'feature' | 'criteria'>[],
  sources: LinkSources,
) => {
  const states: Record<string, TestState> = {};
  const byDoc: Record<string, Counts> = {};
  const byFeature: Record<string, Counts> = {};
  for (const d of docs) {
    const doc = emptyCounts();
    const feature = byFeature[d.feature] ?? emptyCounts();
    for (const c of d.criteria) {
      const state = testStateOf(c, sources);
      states[c.id] = state;
      if (state === 'none') continue;
      for (const counts of [doc, feature]) {
        counts.active += 1;
        counts[state] += 1;
      }
    }
    byDoc[d.file] = doc;
    byFeature[d.feature] = feature;
  }
  return { states, byDoc, byFeature };
};

/** 機能ごとに文書を束ねる。機能の並びは名前順、文書は機能の文書（話題なし）を先にする。 */
export const buildFeatures = (docs: Pick<DocEntry, 'file' | 'feature'>[]) => {
  const byFeature = new Map<string, string[]>();
  for (const d of docs)
    byFeature.set(d.feature, [...(byFeature.get(d.feature) ?? []), d.file]);
  return [...byFeature.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, files]) => ({
      id,
      docs: [...files].sort((a, b) => {
        const main = (f: string) => (stemOf(f) === id ? 0 : 1);
        return main(a) - main(b) || a.localeCompare(b);
      }),
    }));
};

// 前後に ID の続き（英数字・ハイフン・.英数字）がある語は、長い語の一部なので拾わない
const ID_TOKEN =
  /(?<![a-z0-9.-])[a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*){1,3}(?:\.\*|\*)?(?![a-z0-9-]|\.[a-z0-9])/g;
const DOC_TOKEN = /requirements-[a-z0-9-]+\.md/g;

/**
 * Issue の本文（題名を含む）から、指している criteria・decisions と文書を探す。
 * ID の完全一致に加え、`sessions.list.access.anon-*` のような末尾の `*` は前方一致で展開する。
 * 文書のファイル名を書いた Issue は、criteria ごとではなく文書に結ぶ。
 */
export const matchIssues = (
  issues: IssueSource[],
  docs: Pick<DocEntry, 'file' | 'criteria' | 'decisions'>[],
) => {
  const ids = docs.flatMap((d) =>
    [...d.criteria, ...d.decisions].map((c) => c.id),
  );
  const known = new Set(ids);
  const docByName = new Map(
    docs.map((d) => [d.file.replace(/^.*\//, ''), d.file]),
  );
  const byCriterion: Record<string, number[]> = {};
  const byDoc: Record<string, number[]> = {};
  const add = (map: Record<string, number[]>, key: string, n: number) => {
    const list = map[key] ?? [];
    if (!list.includes(n)) map[key] = [...list, n];
  };
  for (const { number, body } of [...issues].sort(
    (a, b) => a.number - b.number,
  )) {
    for (const [token] of body.matchAll(ID_TOKEN)) {
      if (token.endsWith('*')) {
        const prefix = token.slice(0, -1);
        // 機能だけ（`sessions.*`）の広すぎる指定は展開しない
        if (prefix.split('.').filter(Boolean).length < 3) continue;
        for (const id of ids)
          if (id.startsWith(prefix)) add(byCriterion, id, number);
      } else if (known.has(token)) add(byCriterion, token, number);
    }
    for (const [name] of body.matchAll(DOC_TOKEN)) {
      const file = docByName.get(name);
      if (!isNil(file)) add(byDoc, file, number);
    }
  }
  return { byCriterion, byDoc };
};

/**
 * 判断どうしと、判断と retired の criteria のつながり。
 * - superseded の判断 → supersededBy の判断（置き換え先）と、その逆（置き換え元）
 * - retired の criteria → 文（decision・reason・rejected）にその ID を書いた判断（推定）
 */
export const linkDecisions = (
  docs: Pick<DocEntry, 'criteria' | 'decisions'>[],
) => {
  const decisions = docs.flatMap((d) => d.decisions);
  const criteria = docs.flatMap((d) => d.criteria);
  const replaces: Record<string, string[]> = {};
  for (const d of decisions) {
    if (typeof d.supersededBy !== 'string') continue;
    replaces[d.supersededBy] = [...(replaces[d.supersededBy] ?? []), d.id];
  }
  const retiredBy: Record<string, string[]> = {};
  const retires: Record<string, string[]> = {};
  // 文の中の文字列だけを改行でつなぐ（JSON にすると改行が \n になり、行の頭の ID の前に n が付く）
  const stringsOf = (v: unknown): string[] =>
    typeof v === 'string'
      ? [v]
      : Array.isArray(v)
        ? v.flatMap(stringsOf)
        : typeof v === 'object' && v !== null
          ? Object.entries(v).flatMap(([k, x]) => [k, ...stringsOf(x)])
          : [];
  const textOf = (d: BlockItem) =>
    stringsOf([d.decision, d.reason, d.rejected]).join('\n');
  for (const c of criteria) {
    if (c.status !== 'retired') continue;
    // 前後の境界は ID_TOKEN と同じ: 後ろに `.段` が続く長い ID の一部では結ばず、文の句点の `.` は許す
    const pattern = new RegExp(
      `(^|[^a-z0-9.-])${escapeRegExp(c.id)}(?![a-z0-9-]|\\.[a-z0-9])`,
    );
    for (const d of decisions) {
      if (!pattern.test(textOf(d))) continue;
      retiredBy[c.id] = [...(retiredBy[c.id] ?? []), d.id];
      retires[d.id] = [...(retires[d.id] ?? []), c.id];
    }
  }
  return { replaces, retiredBy, retires };
};

export type {
  BlockItem,
  Counts,
  DocEntry,
  IssueSummary,
  LinkSources,
  TestState,
};
