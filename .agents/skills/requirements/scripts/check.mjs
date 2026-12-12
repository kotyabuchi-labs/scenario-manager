// 要件定義書（.claude/requirements/requirements-*.md）の criteria / decisions ブロックを検査する。
// 使い方: node <このスキル>/scripts/check.mjs [ファイル...]
//   ファイルを省くと .claude/requirements/requirements-*.md をすべて読む。
//   ブロックを1つも持たないファイルは旧形式として読み飛ばす（失敗にしない）。
// 規則の正本は .claude/templates/requirements-template.md の冒頭のコメント。

import { isMap, isScalar, isSeq, parseDocument, visit } from 'yaml';

import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const REQUIREMENTS_DIR = '.claude/requirements';
const BLOCK_PATTERN = /^```(criteria|decisions)\r?\n([\s\S]*?)^```\s*$/gm;
const HEADING_NUMBERS = Array.from({ length: 10 }, (_, i) => i + 1);

const CRITERIA_KEYS = ['id', 'kind', 'status', 'statement'];
const DECISION_KEYS = [
  'id',
  'status',
  'decision',
  'reason',
  'rejected',
  'supersededBy',
];
const KINDS = ['behavior', 'invariant', 'constraint'];
const CRITERIA_STATUSES = ['active', 'planned', 'retired'];
const DECISION_STATUSES = ['accepted', 'superseded'];
const SEGMENT = '[a-z0-9]+(?:-[a-z0-9]+)*';
const CRITERIA_ID = new RegExp(`^${SEGMENT}(?:\\.${SEGMENT}){2,}$`);
const DECISION_ID = new RegExp(`^${SEGMENT}\\.decision\\.${SEGMENT}$`);
// 確かめ方が決まらない言葉
const VAGUE_WORDS = /適切|正しく|適宜|うまく|きちんと|しっかり|いい感じ/;

const targetFiles = () => {
  const args = process.argv.slice(2);
  if (args.length > 0) return args;
  return readdirSync(REQUIREMENTS_DIR)
    .filter((name) => /^requirements-.+\.md$/.test(name))
    .map((name) => join(REQUIREMENTS_DIR, name));
};

const hasComment = (doc) => {
  let found = Boolean(doc.commentBefore || doc.comment);
  visit(doc, (_key, node) => {
    if (
      node &&
      typeof node === 'object' &&
      (node.comment || node.commentBefore)
    )
      found = true;
  });
  return found;
};

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

const checkFile = (file, problems, allIds) => {
  const text = readFileSync(file, 'utf8');
  const blocks = [...text.matchAll(BLOCK_PATTERN)];
  if (blocks.length === 0) return { file, legacy: true };

  const report = (where, message) =>
    problems.push(`${basename(file)}:${where} ${message}`);

  for (const n of HEADING_NUMBERS) {
    if (!new RegExp(`^## ${n}\\. `, 'm').test(text))
      report(1, `見出し「## ${n}. 」が無い`);
  }

  const items = [];
  for (const block of blocks) {
    const [, type, body] = block;
    const line = lineOf(text, block.index) + 1;
    const doc = parseDocument(body, { schema: 'failsafe', uniqueKeys: true });
    for (const error of doc.errors)
      report(line, `${type} ブロックを YAML として読めない: ${error.message}`);
    if (doc.errors.length > 0) continue;
    if (hasComment(doc))
      report(
        line,
        `${type} ブロックにコメント（#）がある。文が途中で切れていないか確かめ、値を引用符で囲む`,
      );
    if (!isSeq(doc.contents)) {
      report(line, `${type} ブロックが「- id: ...」の並びになっていない`);
      continue;
    }
    for (const node of doc.contents.items) {
      if (!isMap(node)) {
        report(line, `${type} ブロックに項目でない行がある`);
        continue;
      }
      items.push({ type, line, value: node.toJSON(), node });
    }
  }

  const firstSegments = new Set();
  for (const { type, line, value, node } of items) {
    const id = typeof value.id === 'string' ? value.id : '(id なし)';
    const at = (message) => report(line, `${id}: ${message}`);
    const allowedKeys = type === 'criteria' ? CRITERIA_KEYS : DECISION_KEYS;
    for (const key of Object.keys(value)) {
      if (!allowedKeys.includes(key))
        at(`知らない項目「${key}」（綴りの誤りか確かめる）`);
    }

    const idPattern = type === 'criteria' ? CRITERIA_ID : DECISION_ID;
    if (!idPattern.test(id))
      at(
        type === 'criteria'
          ? 'id の形式が {機能}.{話題}.{項目} でない'
          : 'id の形式が {機能}.decision.{項目} でない',
      );
    if (allIds.has(id)) at(`id が重複している（${allIds.get(id)} にもある）`);
    allIds.set(id, basename(file));
    firstSegments.add(id.split('.')[0]);

    if (type === 'criteria') {
      if (!KINDS.includes(value.kind))
        at(`kind が ${KINDS.join(' | ')} のどれでもない: ${value.kind}`);
      if (!CRITERIA_STATUSES.includes(value.status))
        at(
          `status が ${CRITERIA_STATUSES.join(' | ')} のどれでもない: ${value.status}`,
        );
      if (
        typeof value.statement !== 'string' ||
        value.statement.trim().length === 0
      )
        at('statement が無い');
      else if (VAGUE_WORDS.test(value.statement))
        at(
          `statement に確かめ方の決まらない言葉がある: ${value.statement.match(VAGUE_WORDS)[0]}`,
        );
      continue;
    }

    if (!DECISION_STATUSES.includes(value.status))
      at(
        `status が ${DECISION_STATUSES.join(' | ')} のどれでもない: ${value.status}`,
      );
    for (const key of ['decision', 'reason']) {
      if (typeof value[key] !== 'string' || value[key].trim().length === 0)
        at(`${key} が無い`);
    }
    if (value.status === 'superseded' && typeof value.supersededBy !== 'string')
      at('superseded なのに supersededBy が無い');
    if (value.status !== 'superseded' && value.supersededBy !== undefined)
      at('superseded でないのに supersededBy がある');
    const rejected = node.get('rejected', true);
    if (rejected !== undefined) {
      const ok =
        isSeq(rejected) &&
        rejected.items.every(
          (item) => isScalar(item) || (isMap(item) && item.items.length === 1),
        );
      if (!ok) at('rejected は「- 捨てた案: 捨てた理由」の並びで書く');
    }
  }
  if (firstSegments.size > 1)
    report(
      1,
      `1つのファイルに複数の機能の id がある: ${[...firstSegments].join(', ')}`,
    );

  return { file, legacy: false, items };
};

const main = () => {
  const problems = [];
  const allIds = new Map();
  const results = targetFiles().map((file) =>
    checkFile(file, problems, allIds),
  );

  // supersededBy の参照先は、全ファイルを読んでから確かめる
  for (const result of results.filter((r) => !r.legacy)) {
    for (const { line, value } of result.items) {
      if (typeof value.supersededBy !== 'string') continue;
      if (
        !DECISION_ID.test(value.supersededBy) ||
        !allIds.has(value.supersededBy)
      ) {
        problems.push(
          `${basename(result.file)}:${line} ${value.id}: supersededBy の参照先 ${value.supersededBy} が無い`,
        );
      }
    }
  }

  for (const result of results) {
    if (result.legacy) {
      console.log(
        `- ${basename(result.file)}: 旧形式（ブロックなし）のため読み飛ばした`,
      );
      continue;
    }
    const counts = {};
    for (const { type, value } of result.items) {
      const key =
        type === 'criteria'
          ? `${value.kind}/${value.status}`
          : `decision/${value.status}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    const summary = Object.entries(counts)
      .map(([key, n]) => `${key}=${n}`)
      .join(' ');
    console.log(
      `- ${basename(result.file)}: ${result.items.length} 件（${summary}）`,
    );
  }

  if (problems.length > 0) {
    console.error(`\n問題 ${problems.length} 件:`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }
  console.log('\n問題なし');
};

main();
