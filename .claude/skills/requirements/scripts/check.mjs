// 要件定義書（.claude/requirements/requirements-*.md）の criteria / decisions ブロックを検査する。
// 使い方: node <このスキル>/scripts/check.mjs [ファイル...]
//   いつも全ファイルを読む（ID の重複と supersededBy の参照はファイルをまたいで確かめる）。
//   ファイルを指定したときは、そのファイルの問題だけを報告する。
//   ブロックを1つも持たず、綴りを誤った囲みも無いファイルは、旧形式として読み飛ばす。
// 規則の正本は .claude/templates/requirements-template.md の冒頭のコメント。

import { isMap, isScalar, isSeq, parseDocument, visit } from 'yaml';

import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const REQUIREMENTS_DIR = '.claude/requirements';
const BLOCK_PATTERN = /^```(criteria|decisions)\r?\n([\s\S]*?)^```\s*$/gm;
// 綴りを誤った囲み（```critera など）と、名前のあとに空白がある囲み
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
// 節ごとに置ける kind
const KINDS_BY_SECTION = {
  2: ['authorization', 'behavior'],
  5: ['behavior'],
  6: ['invariant'],
  7: ['constraint', 'behavior'],
  8: ['constraint'],
};
const DOCUMENT_STATES = ['検討中', '確定'];

const CRITERIA_KEYS = ['id', 'kind', 'status', 'statement'];
const DECISION_KEYS = [
  'id',
  'status',
  'decision',
  'reason',
  'rejected',
  'supersededBy',
];
const KINDS = ['behavior', 'invariant', 'authorization', 'constraint'];
const CRITERIA_STATUSES = ['active', 'planned', 'retired'];
const DECISION_STATUSES = ['accepted', 'superseded'];
const SEGMENT = '[a-z0-9]+(?:-[a-z0-9]+)*';
// {機能}.{話題}.{項目} か {機能}.{話題}.{小話題}.{項目}
const CRITERIA_ID = new RegExp(`^${SEGMENT}(?:\\.${SEGMENT}){2,3}$`);
const DECISION_ID = new RegExp(`^${SEGMENT}\\.decision\\.${SEGMENT}$`);
// 確かめ方が決まらない言葉（「不適切」は除く）
const VAGUE_WORDS =
  /(?<!不)適切|正しく|適宜|うまく|きちんと|しっかり|いい感じ|速やかに|すぐに|必要に応じて/;

const allFiles = () =>
  readdirSync(REQUIREMENTS_DIR)
    .filter((name) => /^requirements-.+\.md$/.test(name))
    .map((name) => join(REQUIREMENTS_DIR, name));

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

// HTML コメントを空白に置き換える（文字の位置と行番号を保つ）
const stripHtmlComments = (text) =>
  text.replace(HTML_COMMENT, (comment) => comment.replace(/[^\n]/g, ' '));

// 位置 index が属する「## N.」の節の番号
const sectionAt = (text, index) => {
  const before = text.slice(0, index);
  const matches = [...before.matchAll(/^## (\d+)\. /gm)];
  return matches.length === 0 ? undefined : Number(matches.at(-1)[1]);
};

// ファイル名の {機能} と {話題}（requirements-feedback-vote.md → feedback-vote）
const stemOf = (file) =>
  basename(file)
    .replace(/^requirements-/, '')
    .replace(/\.md$/, '');

const checkFile = (file) => {
  const problems = [];
  const raw = readFileSync(file, 'utf8');
  const text = stripHtmlComments(raw);
  const report = (line, message) =>
    problems.push(`${basename(file)}:${line} ${message}`);

  for (const fence of text.matchAll(SUSPICIOUS_FENCE))
    report(
      lineOf(text, fence.index),
      `囲み「${fence[0].trim()}」は criteria / decisions と読めない。綴りと、名前のあとの空白を確かめる`,
    );
  for (const block of raw.matchAll(BLOCK_PATTERN)) {
    if (!text.slice(block.index).startsWith(block[0]))
      report(
        lineOf(raw, block.index),
        `${block[1]} ブロックが HTML コメントの中にある`,
      );
  }

  const blocks = [...text.matchAll(BLOCK_PATTERN)];
  if (blocks.length === 0 && problems.length === 0)
    return { file, legacy: true, problems, items: [] };

  const headings = [...text.matchAll(/^## (\d+)\. (.+?)\s*$/gm)].map((m) => ({
    n: Number(m[1]),
    title: m[2],
    line: lineOf(text, m.index),
  }));
  HEADINGS.forEach((title, i) => {
    const found = headings.find((h) => h.n === i + 1);
    if (found === undefined) report(1, `見出し「## ${i + 1}. ${title}」が無い`);
    else if (found.title !== title)
      report(found.line, `見出し「## ${i + 1}.」の題名は「${title}」にする`);
  });
  const order = headings.map((h) => h.n);
  if (order.some((n, i) => i > 0 && n <= order[i - 1]))
    report(1, '見出し「## N.」が番号順に並んでいない');

  const state = text.match(/^- 状態: (.+?)\s*$/m);
  if (state === null) report(1, '冒頭の「- 状態:」が無い');
  else if (!DOCUMENT_STATES.includes(state[1]))
    report(
      lineOf(text, state.index),
      `「- 状態:」は ${DOCUMENT_STATES.join(' | ')} のどれかにする（実装の状況は書かない）: ${state[1]}`,
    );
  for (const label of ['画面モック', '関連する計画']) {
    if (!new RegExp(`^- ${label}: \\S`, 'm').test(text))
      report(1, `冒頭の「- ${label}:」が無い`);
  }

  const items = [];
  for (const block of blocks) {
    const [, type, body] = block;
    const blockLine = lineOf(text, block.index) + 1;
    const section = sectionAt(text, block.index);
    const doc = parseDocument(body, { schema: 'failsafe', uniqueKeys: true });
    for (const error of doc.errors)
      report(
        blockLine,
        `${type} ブロックを YAML として読めない: ${error.message}`,
      );
    if (doc.errors.length > 0) continue;
    if (hasComment(doc))
      report(
        blockLine,
        `${type} ブロックにコメント（#）がある。文が途中で切れていないか確かめ、値を引用符で囲む`,
      );
    if (type === 'decisions' && section !== 9)
      report(blockLine, 'decisions ブロックは「## 9. 決定事項」に置く');
    if (type === 'criteria' && KINDS_BY_SECTION[section] === undefined)
      report(
        blockLine,
        `「## ${section}.」には criteria ブロックを置かない（置けるのは ## ${Object.keys(KINDS_BY_SECTION).join('・')}）`,
      );
    if (!isSeq(doc.contents)) {
      report(blockLine, `${type} ブロックが「- id: ...」の並びになっていない`);
      continue;
    }
    for (const node of doc.contents.items) {
      const line =
        blockLine + body.slice(0, node.range?.[0] ?? 0).split('\n').length - 1;
      if (!isMap(node)) {
        report(line, `${type} ブロックに項目でない行がある`);
        continue;
      }
      items.push({ type, line, section, value: node.toJSON(), node });
    }
  }

  const stem = stemOf(file);
  for (const { type, line, section, value, node } of items) {
    const id = typeof value.id === 'string' ? value.id : '(id なし)';
    const at = (message) => report(line, `${id}: ${message}`);
    const allowedKeys = type === 'criteria' ? CRITERIA_KEYS : DECISION_KEYS;
    for (const key of Object.keys(value)) {
      if (!allowedKeys.includes(key))
        at(`知らない項目「${key}」（綴りの誤りか確かめる）`);
    }

    const segments = id.split('.');
    if (type === 'criteria') {
      if (!CRITERIA_ID.test(id))
        at(
          'id の形式が {機能}.{話題}.{項目}（または {機能}.{話題}.{小話題}.{項目}）でない',
        );
      if (segments.includes('decision'))
        at('criteria の id に decision の段は使わない');
      if (stem !== segments[0] && stem !== `${segments[0]}-${segments[1]}`)
        at(
          `id の先頭がファイル名（requirements-${stem}.md）の {機能}（話題のファイルでは {機能}.{話題}）とそろっていない`,
        );
    } else {
      if (!DECISION_ID.test(id))
        at('id の形式が {機能}.decision.{話題}-{項目} でない');
      const topic = stem.startsWith(`${segments[0]}-`)
        ? stem.slice(segments[0].length + 1)
        : undefined;
      if (stem !== segments[0] && topic === undefined)
        at(
          `id の先頭がファイル名（requirements-${stem}.md）の {機能} とそろっていない`,
        );
      else if (topic !== undefined && !segments[2]?.startsWith(`${topic}-`))
        at(
          `話題のファイルの decisions は {機能}.decision.${topic}-{項目} にする`,
        );
    }

    if (type === 'criteria') {
      if (!KINDS.includes(value.kind))
        at(`kind が ${KINDS.join(' | ')} のどれでもない: ${value.kind}`);
      else if (!(KINDS_BY_SECTION[section] ?? []).includes(value.kind))
        at(
          `kind: ${value.kind} は「## ${section}.」に置かない（テンプレートの「節と kind の対応」）`,
        );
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

  return { file, legacy: false, problems, items };
};

const main = () => {
  const targets = new Set(process.argv.slice(2).map((f) => basename(f)));
  const results = allFiles().map(checkFile);
  for (const name of targets) {
    if (!results.some((r) => basename(r.file) === name))
      results.push({
        file: name,
        legacy: false,
        problems: [`${name}: ${REQUIREMENTS_DIR} に無い`],
        items: [],
      });
  }

  // ID の重複と supersededBy の参照は、全ファイルを読んでから確かめる
  const owners = new Map();
  for (const result of results) {
    for (const item of result.items) {
      if (typeof item.value.id !== 'string') continue;
      const list = owners.get(item.value.id) ?? [];
      list.push({ result, item });
      owners.set(item.value.id, list);
    }
  }
  for (const [id, list] of owners) {
    if (list.length < 2) continue;
    for (const { result, item } of list) {
      const others = list
        .filter((o) => o.item !== item)
        .map((o) => `${basename(o.result.file)}:${o.item.line}`);
      result.problems.push(
        `${basename(result.file)}:${item.line} ${id}: id が重複している（${others.join(', ')} にもある）`,
      );
    }
  }
  for (const result of results) {
    for (const { line, value } of result.items) {
      if (typeof value.supersededBy !== 'string') continue;
      const target = owners.get(value.supersededBy)?.[0]?.item;
      const where = `${basename(result.file)}:${line} ${value.id}:`;
      if (value.supersededBy === value.id)
        result.problems.push(`${where} supersededBy が自分自身を指している`);
      else if (target === undefined || target.type !== 'decisions')
        result.problems.push(
          `${where} supersededBy の参照先 ${value.supersededBy} が decisions に無い`,
        );
      else if (target.value.status !== 'accepted')
        result.problems.push(
          `${where} supersededBy の参照先 ${value.supersededBy} が accepted でない`,
        );
    }
  }

  const shown = results.filter(
    (r) => targets.size === 0 || targets.has(basename(r.file)),
  );
  for (const result of shown) {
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

  const problems = shown.flatMap((r) => r.problems);
  if (problems.length > 0) {
    console.error(`\n問題 ${problems.length} 件:`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }
  console.log('\n問題なし');
};

main();
