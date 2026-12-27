import { isNil } from 'ramda';
import { isMap, isNode, isScalar, isSeq, parseDocument, visit } from 'yaml';
import { z } from 'zod';

import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export const REQUIREMENTS_DIR = '.claude/requirements';

// 書式の正本は .claude/templates/requirements-template.md の冒頭のコメント。
// 閉じの無い囲みは、中身（2番目のグループ）が undefined のまま開きの行だけに当たる。
const BLOCK_PATTERN =
  /^```(criteria|decisions)\r?(?:\n|$)(?:((?:(?!```)[^\n]*\n)*)```\s*$)?/gm;
// 綴りを誤った囲みと、名前のあとに空白がある囲みを拾う。
const SUSPICIOUS_FENCE =
  /^```(?!(?:criteria|decisions)\r?$)[ \t]*((?:crit|decis)[^\r\n]*)\r?$/gm;
const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const HEADINGS = [
  '目的',
  '利用者と権限',
  '範囲',
  '利用者の流れ',
  '機能要件',
  '業務ルールと不変条件',
  '入力の検証とエラー時の振る舞い',
  '非機能要件',
  '決定事項',
  '未決定事項',
];
const SEGMENT = '[a-z0-9]+(?:-[a-z0-9]+)*';
const CONDITION_ID = new RegExp(`^${SEGMENT}$`);

/** 要件定義書 requirements-{名前}.md の名前。ID の規則と、文書ごとの台帳のファイル名に使う。 */
export const requirementsNameOf = (file: string) =>
  basename(file)
    .replace(/^requirements-/, '')
    .replace(/\.md$/, '');

/** criteria の {機能}.{話題}.{項目} または {機能}.{話題}.{小話題}.{項目} の形式。 */
/** データの状態と操作の拒否は、DB を通す統合テストでしか確かめたことにしない。 */
export const requiresIntegration = ({ kind }: { kind: string }) =>
  kind === 'invariant' || kind === 'authorization';

const CRITERIA_PATTERN = `^${SEGMENT}(?:\\.${SEGMENT}){2,3}`;
export const CRITERIA_ID = new RegExp(`${CRITERIA_PATTERN}$`);
/** テストと不足一覧から条件を指す参照。要件自体の ID に # は使わない。 */
export const CRITERIA_REFERENCE = new RegExp(
  `${CRITERIA_PATTERN}(?:#${SEGMENT})?$`,
);

const DECISION_ID = new RegExp(`^${SEGMENT}\\.decision\\.${SEGMENT}$`);
// 「不適切」は確かめ方の決まらない言葉に含めない。
const VAGUE_WORDS =
  /(?<!不)適切|正しく|適宜|うまく|きちんと|しっかり|いい感じ|速やかに|すぐに|必要に応じて/;

const documentState = z.enum(['検討中', '確定']);
const nonBlank = z.string().refine((value) => value.trim().length > 0);
// 多くの入口に当てはまる共通要件の、当てはまる入口の種類。
const criterionScopeSchema = z.enum([
  'screen',
  'screen-operation',
  'server-read',
  'server-write',
  'http-api',
  'background',
]);
const criteriaSchema = z.strictObject({
  id: z.string().regex(CRITERIA_ID),
  kind: z.enum(['behavior', 'invariant', 'authorization', 'constraint']),
  status: z.enum(['active', 'planned', 'retired']),
  statement: nonBlank,
  conditions: z
    .array(
      z.strictObject({
        id: z.string().regex(CONDITION_ID),
        expectation: nonBlank,
        reason: nonBlank.optional(),
      }),
    )
    .min(2)
    .refine(
      (items) =>
        new Set(items.map((item) => item.id)).size === items.length &&
        new Set(items.map((item) => item.expectation.trim())).size ===
          items.length,
    )
    .optional(),
  scope: z
    .array(criterionScopeSchema)
    .min(1)
    .refine((scopes) => new Set(scopes).size === scopes.length)
    .optional(),
});
const decisionSchema = z.strictObject({
  id: z.string().regex(DECISION_ID),
  status: z.enum(['accepted', 'superseded']),
  decision: nonBlank,
  reason: nonBlank,
  rejected: z
    .custom(
      (node) =>
        isSeq(node) &&
        node.items.every(
          (item) => isScalar(item) || (isMap(item) && item.items.length === 1),
        ),
    )
    .optional(),
  supersededBy: z.string().optional(),
});
const fieldValuesSchema = z.custom<{ [key: string]: unknown }>(
  (value) =>
    !isNil(value) && typeof value === 'object' && !Array.isArray(value),
);
type FieldValues = z.infer<typeof fieldValuesSchema>;

const KINDS_BY_SECTION = new Map<
  number,
  readonly z.infer<typeof criteriaSchema.shape.kind>[]
>([
  [2, ['authorization', 'behavior']],
  [5, ['behavior']],
  [6, ['invariant']],
  [7, ['constraint', 'behavior']],
  [8, ['constraint']],
]);
const DECISIONS_SECTION = 9;

type Location = { file: string; line: number };
type RequirementProblem = Location & { message: string };
type Criterion = Location & z.infer<typeof criteriaSchema>;
type RequirementEntry =
  | Criterion
  | (Location &
      Pick<z.infer<typeof decisionSchema>, 'id' | 'status'> & {
        kind: 'decision';
        statement: z.infer<typeof decisionSchema.shape.decision>;
      });

type Report = (line: number, message: string) => void;
type Item = {
  type: 'criteria' | 'decisions';
  line: number;
  value: FieldValues;
};
type FileResult = {
  file: string;
  legacy: boolean;
  items: Item[];
  entries: RequirementEntry[];
  problems: RequirementProblem[];
};

const lineOf = (text: string, index: number) =>
  text.slice(0, index).split('\n').length;

const sectionAt = (text: string, index: number) => {
  const section = [...text.slice(0, index).matchAll(/^## (\d+)\. /gm)].at(-1);
  return isNil(section) ? undefined : Number(section[1]);
};

const checkDocument = (text: string, report: Report) => {
  const headings = [...text.matchAll(/^## (\d+)\. (.+?)\s*$/gm)].map(
    (match) => ({
      number: Number(match[1]),
      title: match[2],
      line: lineOf(text, match.index),
    }),
  );
  HEADINGS.forEach((title, index) => {
    const number = index + 1;
    const found = headings.find((heading) => heading.number === number);
    if (isNil(found)) report(1, `見出し「## ${number}. ${title}」が無い`);
    else if (found.title !== title)
      report(found.line, `見出し「## ${number}.」の題名は「${title}」にする`);
  });
  if (
    headings.some(
      ({ number }, index) => number <= (headings[index - 1]?.number ?? -1),
    )
  )
    report(1, '見出し「## N.」が番号順に並んでいない');

  const state = text.match(/^- 状態: (.+?)\s*$/m);
  if (isNil(state)) report(1, '冒頭の「- 状態:」が無い');
  else if (!documentState.safeParse(state[1]).success)
    report(
      lineOf(text, state.index ?? 0),
      `「- 状態:」は ${documentState.options.join(' | ')} のどれかにする（実装の状況は書かない）: ${state[1]}`,
    );
  for (const label of ['画面モック', '関連する計画']) {
    if (!new RegExp(`^- ${label}: \\S`, 'm').test(text))
      report(1, `冒頭の「- ${label}:」が無い`);
  }
};

const describeValue = (value: unknown): string => {
  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
};

/** 節の番号を文に入れる呼び方にする。番号付きの節より前なら、そのことを書く。 */
const sectionLabel = (section: number | undefined) =>
  isNil(section) ? '番号付きの節の外' : `「## ${section}.」`;

const checkCriterion = (
  value: FieldValues,
  location: Location,
  stem: string,
  section: number | undefined,
  at: (message: string) => void,
): RequirementEntry | undefined => {
  const parsed = criteriaSchema.safeParse(value);
  const invalidFields = new Set(
    parsed.success ? [] : parsed.error.issues.map(({ path }) => path[0]),
  );
  const id = typeof value.id === 'string' ? value.id : '(id なし)';
  const segments = id.split('.');
  if (invalidFields.has('id'))
    at(
      'id の形式が {機能}.{話題}.{項目}（または {機能}.{話題}.{小話題}.{項目}）でない',
    );
  if (segments.includes('decision'))
    at('criteria の id に decision の段は使わない');
  if (stem !== segments[0] && stem !== `${segments[0]}-${segments[1]}`)
    at(
      `id の先頭がファイル名（requirements-${stem}.md）の {機能}（話題のファイルでは {機能}.{話題}）とそろっていない`,
    );

  const kind = criteriaSchema.shape.kind.safeParse(value.kind);
  const kinds = isNil(section) ? undefined : KINDS_BY_SECTION.get(section);
  if (!kind.success)
    at(
      `kind が ${criteriaSchema.shape.kind.options.join(' | ')} のどれでもない: ${describeValue(value.kind)}`,
    );
  else if (!kinds?.includes(kind.data))
    at(
      `kind: ${kind.data} は${sectionLabel(section)}に置かない（テンプレートの「節と kind の対応」）`,
    );
  if (invalidFields.has('status'))
    at(
      `status が ${criteriaSchema.shape.status.options.join(' | ')} のどれでもない: ${describeValue(value.status)}`,
    );
  if (invalidFields.has('conditions'))
    at(
      'conditions は2件以上必要です。id は英小文字・数字・ハイフン、expectation は空でない文にし、それぞれ重複を避けてください（reason は任意）',
    );
  if (!isNil(value.conditions) && !isNil(value.scope))
    at(
      'scope と conditions は併用できない。共通要件の条件は入口ごとの台帳に書く',
    );
  if (invalidFields.has('scope'))
    at(
      `scope は ${criterionScopeSchema.options.join(' | ')} を重複なく並べた配列にする`,
    );
  if (invalidFields.has('statement')) at('statement が無い');
  else if (typeof value.statement === 'string') {
    const vague = value.statement.match(VAGUE_WORDS);
    if (!isNil(vague))
      at(`statement に確かめ方の決まらない言葉がある: ${vague[0]}`);
  }
  return parsed.success ? { ...location, ...parsed.data } : undefined;
};

const checkDecision = (
  value: FieldValues,
  location: Location,
  stem: string,
  at: (message: string) => void,
): RequirementEntry | undefined => {
  const parsed = decisionSchema.safeParse(value);
  const invalidFields = new Set(
    parsed.success ? [] : parsed.error.issues.map(({ path }) => path[0]),
  );
  const id = typeof value.id === 'string' ? value.id : '(id なし)';
  const [feature = '', , item] = id.split('.');
  const topic = stem.startsWith(`${feature}-`)
    ? stem.slice(feature.length + 1)
    : undefined;
  if (invalidFields.has('id'))
    at('id の形式が {機能}.decision.{話題}-{項目} でない');
  if (stem !== feature && isNil(topic))
    at(
      `id の先頭がファイル名（requirements-${stem}.md）の {機能} とそろっていない`,
    );
  else if (!isNil(topic) && !item?.startsWith(`${topic}-`))
    at(`話題のファイルの decisions は {機能}.decision.${topic}-{項目} にする`);

  if (invalidFields.has('status'))
    at(
      `status が ${decisionSchema.shape.status.options.join(' | ')} のどれでもない: ${describeValue(value.status)}`,
    );
  for (const key of ['decision', 'reason']) {
    if (invalidFields.has(key)) at(`${key} が無い`);
  }
  if (value.status === 'superseded' && typeof value.supersededBy !== 'string')
    at('superseded なのに supersededBy が無い');
  if (value.status !== 'superseded' && Object.hasOwn(value, 'supersededBy'))
    at('superseded でないのに supersededBy がある');
  if (invalidFields.has('rejected'))
    at('rejected は「- 捨てた案: 捨てた理由」の並びで書く');

  if (!parsed.success) return undefined;
  return {
    ...location,
    id: parsed.data.id,
    kind: 'decision',
    status: parsed.data.status,
    statement: parsed.data.decision,
  };
};

type ParsedItem = Item & { section: number | undefined };

const readBlock = (
  type: Item['type'],
  body: string,
  blockLine: number,
  section: number | undefined,
  report: Report,
): ParsedItem[] => {
  try {
    const doc = parseDocument(body, { schema: 'failsafe', uniqueKeys: true });
    for (const error of doc.errors)
      report(
        blockLine,
        `${type} ブロックを YAML として読めない: ${error.message}`,
      );
    if (doc.errors.length > 0) return [];

    let hasComment = Boolean(doc.commentBefore || doc.comment);
    visit(doc, (_key, node) => {
      if (isNode(node))
        hasComment ||= Boolean(node.comment || node.commentBefore);
    });
    if (hasComment)
      report(
        blockLine,
        `${type} ブロックにコメント（#）がある。文が途中で切れていないか確かめ、値を引用符で囲む`,
      );
    if (type === 'decisions' && section !== DECISIONS_SECTION)
      report(blockLine, 'decisions ブロックは「## 9. 決定事項」に置く');
    if (
      type === 'criteria' &&
      (isNil(section) || !KINDS_BY_SECTION.has(section))
    )
      report(
        blockLine,
        `${sectionLabel(section)}には criteria ブロックを置かない（置けるのは ## ${[...KINDS_BY_SECTION.keys()].join('・')}）`,
      );
    if (!isSeq(doc.contents)) {
      report(blockLine, `${type} ブロックが「- id: ...」の並びになっていない`);
      return [];
    }
    return doc.contents.items.flatMap((node) => {
      const offset = isNode(node) ? (node.range?.[0] ?? 0) : 0;
      const line = blockLine + lineOf(body, offset) - 1;
      if (!isMap(node)) {
        report(line, `${type} ブロックに項目でない行がある`);
        return [];
      }
      const value = fieldValuesSchema.safeParse(node.toJSON());
      if (!value.success) {
        report(line, `${type} ブロックに項目でない行がある`);
        return [];
      }
      // rejected の要素数は YAML のノードで確かめる。
      const rejected = node.get('rejected', true);
      if (type === 'decisions' && !isNil(rejected))
        value.data.rejected = rejected;
      return [{ type, line, section, value: value.data }];
    });
  } catch (error) {
    report(
      blockLine,
      `${type} ブロックを YAML として読めない: ${error instanceof Error ? error.message : describeValue(error)}`,
    );
    return [];
  }
};

/**
 * 要件定義書の読み元。ファイル名の一覧は REQUIREMENTS_DIR 直下の名前、read は
 * リポジトリのルートからのパスを受け取る（作業ツリー・index・比較元のコミットを同じ検査に通す）。
 */
type RequirementsSource = {
  names: () => string[];
  read: (file: string) => string;
};

const readRequirementsFile = (
  source: RequirementsSource,
  file: string,
): FileResult => {
  const problems: RequirementProblem[] = [];
  const report: Report = (line, message) => {
    problems.push({ file, line, message });
  };
  const result: FileResult = {
    file,
    legacy: false,
    items: [],
    entries: [],
    problems,
  };
  let raw: string;
  try {
    raw = source.read(file);
  } catch {
    report(1, '要件定義書を読み込めない');
    return result;
  }

  // HTML コメントを空白に置き換え、文字の位置と行番号を保つ。
  const text = raw.replace(HTML_COMMENT, (comment) =>
    comment.replace(/[^\n]/g, ' '),
  );
  for (const fence of text.matchAll(SUSPICIOUS_FENCE))
    report(
      lineOf(text, fence.index),
      `囲み「${fence[0].trim()}」は criteria / decisions と読めない。綴りと、名前のあとの空白を確かめる`,
    );
  for (const block of raw.matchAll(BLOCK_PATTERN)) {
    if (!text.startsWith(block[0], block.index))
      report(
        lineOf(raw, block.index),
        `${block[1]} ブロックが HTML コメントの中にある`,
      );
  }

  const blocks = [...text.matchAll(BLOCK_PATTERN)];
  if (blocks.length === 0 && problems.length === 0) {
    result.legacy = true;
    return result;
  }
  checkDocument(text, report);
  const items = blocks.flatMap((block) => {
    const [, type, body] = block;
    if (type !== 'criteria' && type !== 'decisions') return [];
    if (isNil(body)) {
      report(
        lineOf(text, block.index),
        `${type} ブロックの閉じの \`\`\` が無い`,
      );
      return [];
    }
    return readBlock(
      type,
      body,
      lineOf(text, block.index) + 1,
      sectionAt(text, block.index),
      report,
    );
  });
  result.items = items;

  const stem = requirementsNameOf(file);
  for (const { type, line, value, section } of items) {
    const id = typeof value.id === 'string' ? value.id : '(id なし)';
    const at = (message: string) => report(line, `${id}: ${message}`);
    const shape =
      type === 'criteria' ? criteriaSchema.shape : decisionSchema.shape;
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(shape, key))
        at(`知らない項目「${key}」（綴りの誤りか確かめる）`);
    }
    const entry =
      type === 'criteria'
        ? checkCriterion(value, { file, line }, stem, section, at)
        : checkDecision(value, { file, line }, stem, at);
    if (!isNil(entry)) result.entries.push(entry);
  }
  return result;
};

const checkReferences = (results: FileResult[]) => {
  // 形に問題のある項目も参照の検査には含め、同じ ID の出現箇所をすべて報告する。
  const owners = new Map<string, { result: FileResult; item: Item }[]>();
  for (const result of results) {
    for (const item of result.items) {
      const { id } = item.value;
      if (typeof id !== 'string') continue;
      const list = owners.get(id) ?? [];
      list.push({ result, item });
      owners.set(id, list);
    }
  }
  for (const [id, list] of owners) {
    if (list.length < 2) continue;
    for (const { result, item } of list) {
      const others = list
        .filter((owner) => owner.item !== item)
        .map((owner) => `${basename(owner.result.file)}:${owner.item.line}`);
      result.problems.push({
        file: result.file,
        line: item.line,
        message: `${id}: id が重複している（${others.join(', ')} にもある）`,
      });
    }
  }
  for (const result of results) {
    for (const { line, value } of result.items) {
      const { id, supersededBy } = value;
      if (typeof supersededBy !== 'string') continue;
      const target = owners.get(supersededBy)?.[0]?.item;
      const report = (message: string) =>
        result.problems.push({
          file: result.file,
          line,
          message: `${describeValue(id)}: ${message}`,
        });
      if (supersededBy === id) report('supersededBy が自分自身を指している');
      else if (target?.type !== 'decisions')
        report(`supersededBy の参照先 ${supersededBy} が decisions に無い`);
      else if (target.value.status !== 'accepted')
        report(`supersededBy の参照先 ${supersededBy} が accepted でない`);
    }
  }
};

const summarize = ({ file, legacy, items }: FileResult) => {
  const counts = new Map<string, number>();
  for (const { type, value } of items) {
    const kind = type === 'criteria' ? describeValue(value.kind) : 'decision';
    const key = `${kind}/${describeValue(value.status)}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const criteriaCount = items.filter(({ type }) => type === 'criteria').length;
  return {
    file,
    legacy,
    criteriaCount,
    decisionCount: items.length - criteriaCount,
    counts,
  };
};

/** 作業ツリーの要件定義書を読む。 */
export const workingTreeRequirementsSource = (
  root: string,
): RequirementsSource => ({
  names: () => readdirSync(join(root, REQUIREMENTS_DIR)),
  read: (file) => readFileSync(join(root, file), 'utf8'),
});

/** 全要件定義書を読み、項目の一覧とファイル内・ファイル間の検査結果を返す。 */
export const readRequirementsFrom = (source: RequirementsSource) => {
  let names: string[];
  try {
    names = source.names();
  } catch (error) {
    const missingDirectory =
      error instanceof Error && 'code' in error && error.code === 'ENOENT';
    return {
      files: [],
      entries: [],
      problems: missingDirectory
        ? []
        : [
            {
              file: REQUIREMENTS_DIR,
              line: 1,
              message: '要件定義書の一覧を読み込めない',
            },
          ],
    };
  }
  const results = names
    .filter((name) => /^requirements-.+\.md$/.test(name))
    .sort()
    .map((name) => readRequirementsFile(source, `${REQUIREMENTS_DIR}/${name}`));
  checkReferences(results);
  return {
    files: results.map(summarize),
    entries: results.flatMap(({ entries }) => entries),
    problems: results.flatMap(({ problems }) => problems),
  };
};

/** 作業ツリーの全要件定義書を読む。 */
export const readRequirements = (root: string) =>
  readRequirementsFrom(workingTreeRequirementsSource(root));

type CriterionScope = z.infer<typeof criterionScopeSchema>;

export type {
  Criterion,
  CriterionScope,
  RequirementEntry,
  RequirementProblem,
  RequirementsSource,
};
