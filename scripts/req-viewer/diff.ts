// 2つの時点の要件定義書の比べ方と、ビュワーで読んだ内容の覚え方。
// 生成（build.ts）と、ビュワーの画面（型を外した diff.js）の両方で使う。ブラウザで動かすので、
// 実行時の import を足さない（ramda の isNil も使えない）。

import type { BlockItem, DocEntry } from './model';

/** 要件定義書の本文。criteria・decisions の囲みは ID ごとに比べるので除き、続いた空行は1つにまとめる。 */
export const bodyOf = (markdown: string) =>
  markdown
    .replace(/\r\n/g, '\n')
    .replace(
      /^```(?:criteria|decisions)[ \t]*\n(?:.*\n)*?```[ \t]*(?:\n|$)/gm,
      '',
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();

type FieldChange = { key: string; before: string | null; after: string | null };
type ItemChange = {
  id: string;
  type: 'criterion' | 'decision';
  change: 'added' | 'changed' | 'removed';
  /** 別の文書から移した項目の、移動元のファイル */
  movedFrom: string | null;
  /** 変わった欄。足した項目は今の文書から引けるので空にし、消した項目は前の中身をすべて入れる */
  fields: FieldChange[];
};
type DocChange = {
  file: string;
  title: string;
  change: 'added' | 'changed' | 'removed';
  bodyChanged: boolean;
  items: ItemChange[];
};
type DiffDoc = Pick<
  DocEntry,
  'file' | 'title' | 'markdown' | 'criteria' | 'decisions'
>;

// 欄の値を、比べて表示するための文にする。並びと対応は1件を1行にする
const fieldText = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(fieldText).join('\n');
  if (typeof value === 'object' && value !== null)
    return Object.entries(value)
      .map(([k, v]) => `${k}: ${fieldText(v)}`)
      .join('\n');
  return String(value ?? '').trim();
};

// 行と節は、ほかの項目を足しただけで変わるので比べない
const POSITION_KEYS = new Set(['id', 'section', 'line']);
const diffFields = (before: BlockItem, after: BlockItem | null) =>
  [...new Set([...Object.keys(before), ...Object.keys(after ?? {})])]
    .filter((key) => !POSITION_KEYS.has(key))
    .map((key) => ({
      key,
      before: key in before ? fieldText(before[key]) : null,
      after: after !== null && key in after ? fieldText(after[key]) : null,
    }))
    .filter((f) => f.before !== f.after);

/**
 * 2つの時点の要件定義書を比べる。criteria・decisions は ID で突き合わせ（並べ替えや別の文書への移動を
 * 削除と追加にしない）、それ以外の本文は変わったかどうかだけを出す。並びは今の文書の順で、消した文書を最後に置く。
 */
export const diffDocs = (before: DiffDoc[], after: DiffDoc[]): DocChange[] => {
  const itemsOf = (d: DiffDoc) => [
    ...d.criteria.map((item) => ({ item, type: 'criterion' as const })),
    ...d.decisions.map((item) => ({ item, type: 'decision' as const })),
  ];
  const oldDocs = new Map(before.map((d) => [d.file, d]));
  const oldItems = new Map(
    before.flatMap((d) =>
      itemsOf(d).map(({ item }) => [item.id, { item, file: d.file }] as const),
    ),
  );
  const newIds = new Set(
    after.flatMap((d) => itemsOf(d).map(({ item }) => item.id)),
  );
  const removedItems = (d: DiffDoc): ItemChange[] =>
    itemsOf(d)
      .filter(({ item }) => !newIds.has(item.id))
      .map(({ item, type }) => ({
        id: item.id,
        type,
        change: 'removed',
        movedFrom: null,
        fields: diffFields(item, null),
      }));

  const current = after.flatMap((d): DocChange[] => {
    const oldDoc = oldDocs.get(d.file);
    const items = itemsOf(d).flatMap(({ item, type }): ItemChange[] => {
      const old = oldItems.get(item.id);
      if (old === undefined)
        return [
          { id: item.id, type, change: 'added', movedFrom: null, fields: [] },
        ];
      const fields = diffFields(old.item, item);
      const movedFrom = old.file === d.file ? null : old.file;
      return fields.length > 0 || movedFrom !== null
        ? [{ id: item.id, type, change: 'changed', movedFrom, fields }]
        : [];
    });
    const { file, title } = d;
    if (oldDoc === undefined)
      return [{ file, title, change: 'added', bodyChanged: false, items }];
    const allItems = [...items, ...removedItems(oldDoc)];
    const bodyChanged = bodyOf(oldDoc.markdown) !== bodyOf(d.markdown);
    return allItems.length > 0 || bodyChanged
      ? [{ file, title, change: 'changed', bodyChanged, items: allItems }]
      : [];
  });
  const newFiles = new Set(after.map((d) => d.file));
  const removed = before
    .filter((d) => !newFiles.has(d.file))
    .map(
      (d): DocChange => ({
        file: d.file,
        title: d.title,
        change: 'removed',
        bodyChanged: false,
        items: removedItems(d),
      }),
    );
  return [...current, ...removed];
};

/** 比べた結果を、画面に渡す形にしたもの。bodyBefore は前の本文を bodies から引くキーで、本文が同じなら null */
type DocDiff = Omit<DocChange, 'bodyChanged'> & { bodyBefore: string | null };

/**
 * 2つの時点を比べ、本文の変わった文書には前後の本文を添える。
 * 今の本文は bodies をファイル名で引き、前の本文は beforeKey の返すキーで引く。
 */
export const compareDocs = (
  before: DiffDoc[],
  after: DiffDoc[],
  beforeKey: (file: string) => string,
) => {
  const oldDocs = new Map(before.map((d) => [d.file, d]));
  const newDocs = new Map(after.map((d) => [d.file, d]));
  const bodies: Record<string, string> = {};
  const docs = diffDocs(before, after).map(
    ({ bodyChanged, ...change }): DocDiff => {
      if (!bodyChanged) return { ...change, bodyBefore: null };
      const bodyBefore = beforeKey(change.file);
      bodies[bodyBefore] = bodyOf(oldDocs.get(change.file)?.markdown ?? '');
      bodies[change.file] = bodyOf(newDocs.get(change.file)?.markdown ?? '');
      return { ...change, bodyBefore };
    },
  );
  return { docs, bodies };
};

/** ビュワーで読んだ要件定義書の内容と、最後に読んだ時刻（ISO 形式） */
type Seen = { at: string; docs: DiffDoc[] };

/** 比べる相手として残す、前に読んだ内容の数 */
export const SEEN_LIMIT = 5;

/** 読んだ内容を履歴の先頭に足す。履歴は新しい順で、先頭が今の内容、2件目からが前に読んだ内容。 */
export const recordSeen = (
  history: Seen[],
  docs: DiffDoc[],
  at: string,
): Seen[] => {
  const contentOf = (list: DiffDoc[]) =>
    JSON.stringify(list.map((d) => [d.file, d.markdown]));
  const now = contentOf(docs);
  const current: Seen = {
    at,
    docs: docs.map(({ file, title, markdown, criteria, decisions }) => ({
      file,
      title,
      markdown,
      criteria,
      decisions,
    })),
  };
  return [
    current,
    ...history.filter((seen) => contentOf(seen.docs) !== now),
  ].slice(0, SEEN_LIMIT + 1);
};
