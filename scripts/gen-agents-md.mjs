#!/usr/bin/env node

/**
 * AGENTS.md 生成器
 *
 * Codex 用の `AGENTS.md` を、以下を結合して生成する:
 *   1. .claude/harness/agents-preamble.md（プロジェクト概要・規約以外の文脈）
 *   2. .claude/rules/<whitelist> の【目次】（各ルールの読むとき・ファイルの場所・節の見出し）
 *
 * ルールの本文は埋め込まない。Codex はリポジトリ内のファイルを読めるので、目次から該当ファイルを読ませる。
 * 本文を埋め込むと Codex が読み込める上限（project_doc_max_bytes、既定 32KB）を超えて
 * 後半が切り捨てられ、かえって規約が届かなくなる（2026-11 に全文ミラーで 64KB まで膨らみ発生した）。
 *
 * 節の見出しはルールファイルの `## ` 行から自動で抜き出すため、ルールを編集すれば目次も追従する。
 *
 * 使い方:
 *   node scripts/gen-agents-md.mjs          … AGENTS.md を生成/更新
 *   node scripts/gen-agents-md.mjs --check  … 生成結果と既存を比較し、差分があれば exit 1
 *                                             （lefthook / CI でドリフト検出に使う）
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');

const PREAMBLE = '.claude/harness/agents-preamble.md';
const RULES_DIR = '.claude/rules';

// Codex に案内する「コードがどうあるべきか」の規約と、どんなときに読むか。
// Claude 運用系（plan-mode / agent-strategy / tdd-workflow / codex-harness）と
// Claude ツール固有（bash-rules）は Codex には無関係なため意図的に除外する。
const RULES = [
  {
    file: 'engineering-principles.md',
    when: '常に。実装・設計・リファクタリングのすべてで、他のルールより優先する原則',
  },
  {
    file: 'coding-standards.md',
    when: '常に。命名・Import 順序・コメント・ディレクトリ構成・禁止事項',
  },
  {
    file: 'typescript-rules.md',
    when: '型を書くとき。型はライブラリ・Supabase 生成型・Zod から導出する',
  },
  {
    file: 'react-rules.md',
    when: 'コンポーネントを作る・直すとき。定義・分離・責務・Storybook（必須）・楽観的更新',
  },
  {
    file: 'styling-rules.md',
    when: 'スタイルやトークンを扱うとき。styles.ts 分離・トークン2層・生の色値禁止・UI 指針',
  },
  {
    file: 'form-rules.md',
    when: 'フォームや URL 状態（検索条件など）を扱うとき。React Hook Form + Zod、nuqs',
  },
  {
    file: 'error-handling.md',
    when: 'エラーや null/undefined を扱うとき、DB の件数を取るとき。Result 型、ramda の isNil',
  },
  {
    file: 'api-rules.md',
    when: '画面から呼ぶ保存・読み取り（Hono の API）を足す・直すとき。登録、save・readResult、書き忘れを止めるもの',
  },
  {
    file: 'logging.md',
    when: 'ログを出すとき。LogTape を使う（console 禁止）',
  },
  {
    file: 'icons.md',
    when: 'アイコンを使うとき。@phosphor-icons/react/ssr（絵文字禁止）',
  },
  {
    file: 'accessibility.md',
    when: 'UI を作るとき。フォーカス・キーボード操作・セマンティック HTML・ARIA（コントラストは目標値）',
  },
  {
    file: 'testing-patterns.md',
    when: 'テスト（特に E2E）を書く・直すとき。ポート運用・セレクタの鉄則・専用 DB と fixture',
  },
  {
    file: 'terminology.md',
    when: '画面の文言を書くとき。「スケジュール」と「日程」の使い分け',
  },
];

const AUTOGEN_HEADER = `<!--
  ⚠️ このファイルは自動生成です。直接編集しないこと。
  生成元: ${PREAMBLE} + ${RULES_DIR}/<whitelist> の目次
  再生成: pnpm gen:agents （scripts/gen-agents-md.mjs）
  規約を変えるときは ${RULES_DIR}/*.md または上記プリアンブルを編集し、再生成すること。
  同期は lefthook pre-commit が自動で行う（--check でドリフト検出）。
-->`;

const CODE_FENCE = '```';

/** CRLF を LF に正規化して読み込む（生成物の改行を環境非依存にする） */
function read(relPath) {
  return readFileSync(join(repoRoot, relPath), 'utf8').replace(/\r\n/g, '\n');
}

/** ルールファイルの表題（最初の `# ` 行）と節の見出し（`## ` 行）を抜き出す。コードブロック内は除く */
function outline(relPath) {
  let title = '';
  const sections = [];
  let inCode = false;
  for (const line of read(relPath).split('\n')) {
    if (line.startsWith(CODE_FENCE)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (title === '' && line.startsWith('# ')) {
      title = line.slice(2).trim();
    } else if (line.startsWith('## ')) {
      sections.push(line.slice(3).trim());
    }
  }
  return { title, sections };
}

function build() {
  const parts = [];
  parts.push(AUTOGEN_HEADER);
  parts.push(read(PREAMBLE).trim());
  parts.push('---');
  parts.push(
    [
      '# コーディング規約（目次）',
      '',
      '規約の本文は `.claude/rules/` の各ファイルにある。**作業を始める前に、下の「読むとき」に当てはまるファイルを必ず開いて全文を読み、従うこと。** 目次の要約だけで判断しない。',
      '迷ったら `engineering-principles.md` と `coding-standards.md` を読む。',
    ].join('\n'),
  );
  for (const { file, when } of RULES) {
    const path = `${RULES_DIR}/${file}`;
    const { title, sections } = outline(path);
    parts.push(
      [
        `## ${title}`,
        '',
        `- ファイル: \`${path}\``,
        `- 読むとき: ${when}`,
        `- 節: ${sections.join(' ／ ')}`,
      ].join('\n'),
    );
  }
  return `${parts.join('\n\n')}\n`;
}

const output = build();
const target = join(repoRoot, 'AGENTS.md');
const isCheck = process.argv.includes('--check');

if (isCheck) {
  let current = '';
  try {
    current = readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
  } catch {
    // AGENTS.md が無い場合は未同期扱い
  }
  if (current !== output) {
    console.error(
      'AGENTS.md が最新の規約と同期していません。`pnpm gen:agents` を実行して結果をコミットしてください。',
    );
    process.exit(1);
  }
  console.log('AGENTS.md は同期済みです。');
} else {
  writeFileSync(target, output, 'utf8');
  console.log(
    `AGENTS.md を生成しました（プリアンブル + ${RULES.length} ルールの目次）。`,
  );
}
