// 要件定義書・E2E 台帳・テスト・実装の場所を1つの JSON にまとめ、ビュワー（Artifact）に渡す。
// 使い方: pnpm req-viewer [出力フォルダ]（既定は test-results/req-viewer）
// 出力: <出力フォルダ>/index.html（ビュワー本体の写し）と data.json。このフォルダをそのまま Artifact に公開する

import { parse as parseYaml } from 'yaml';

import { execSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const outDir = process.argv[2] ?? 'test-results/req-viewer';

const rel = (p) => relative(root, p).split(sep).join('/');
const read = (p) => readFileSync(join(root, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));
const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};

// ファイルの行を使い回すための読み込みキャッシュ
const fileLines = new Map();
const linesOf = (file) => {
  if (!fileLines.has(file)) {
    try {
      fileLines.set(file, read(file).split(/\r?\n/));
    } catch {
      fileLines.set(file, null);
    }
  }
  return fileLines.get(file);
};

// 抜粋: 指定行の前後をビュワーに埋め込み、GitHub に繋がらなくても中身を読めるようにする
const snippets = {};
const addSnippet = (file, line, before = 3, after = 14) => {
  const lines = linesOf(file);
  if (!lines || !line) return null;
  const key = `${file}:${line}`;
  if (!snippets[key]) {
    const start = Math.max(1, line - before);
    const end = Math.min(lines.length, line + after);
    snippets[key] = { start, lines: lines.slice(start - 1, end) };
  }
  return key;
};

const walk = (dir, pred, acc = []) => {
  let entries = [];
  try {
    entries = readdirSync(join(root, dir));
  } catch {
    return acc;
  }
  for (const name of entries) {
    if (name === 'node_modules' || name.startsWith('.next')) continue;
    const p = `${dir}/${name}`;
    const st = statSync(join(root, p));
    if (st.isDirectory()) walk(p, pred, acc);
    else if (pred(p)) acc.push(p);
  }
  return acc;
};

// ---- 要件定義書 ----
const parseDoc = (file) => {
  const text = read(file);
  const lines = text.split(/\r?\n/);
  const title = (lines.find((l) => l.startsWith('# ')) ?? file).replace(
    /^# /,
    '',
  );
  const meta = {};
  for (const l of lines.slice(0, 12)) {
    const m = l.match(/^- (状態|画面モック|関連する計画): (.+)$/);
    if (m) meta[m[1]] = m[2].trim();
  }
  const criteria = [];
  const decisions = [];
  let section = '';
  let block = null;
  lines.forEach((l, i) => {
    if (!block && /^#{2,3} /.test(l)) section = l.replace(/^#+ /, '');
    const open = l.match(/^```(criteria|decisions)\s*$/);
    if (!block && open) {
      block = { kind: open[1], start: i + 1, body: [] };
      return;
    }
    if (block && l.trim() === '```') {
      let items = [];
      try {
        items = parseYaml(block.body.join('\n'), { schema: 'failsafe' }) ?? [];
      } catch (e) {
        console.warn(
          `${file}:${block.start} の YAML を読めません: ${e.message}`,
        );
      }
      for (const item of items) {
        if (!item || typeof item !== 'object' || !item.id) continue;
        const offset = block.body.findIndex((b) =>
          b.includes(`id: ${item.id}`),
        );
        const line = block.start + 1 + Math.max(0, offset);
        const entry = { ...item, section, line };
        (block.kind === 'criteria' ? criteria : decisions).push(entry);
      }
      block = null;
      return;
    }
    if (block) block.body.push(l);
  });
  return {
    file,
    title,
    status: meta.状態 ?? null,
    mock: meta.画面モック ?? null,
    plan: meta.関連する計画 ?? null,
    format: criteria.length || decisions.length ? 'new' : 'old',
    markdown: text,
    criteria,
    decisions,
  };
};

const docs = readdirSync(join(root, '.claude/requirements'))
  .filter((n) => n.endsWith('.md'))
  .map((n) => parseDoc(`.claude/requirements/${n}`));

// ---- 台帳: 入口（target）の場所 ----
const inventory = readJson('e2e/ledger/inventory.generated.json');
const nodeById = new Map(inventory.nodes.map((n) => [n.id, n]));
const siteById = new Map(inventory.surfaceAnalysis.sites.map((s) => [s.id, s]));
const bindingById = new Map(
  inventory.surfaceAnalysis.bindings.map((b) => [b.id, b]),
);

const targets = {};
const describeTarget = (id) => {
  if (targets[id]) return targets[id];
  let t = { id, kind: id.split(':')[0], file: null, line: null, label: id };
  const node = nodeById.get(id);
  if (node) {
    t = {
      ...t,
      kind: node.kind,
      file: node.source?.file ?? null,
      line: node.source?.line ?? null,
      label: node.url ? `${node.kind} ${node.url}` : id.replace(/^[a-z]+:/, ''),
    };
  }
  const binding = bindingById.get(id);
  if (binding) {
    const site = siteById.get(binding.siteId);
    const entryNode =
      binding.entry?.kind === 'product' ? nodeById.get(binding.entry.id) : null;
    t = {
      ...t,
      kind: 'surface',
      file: site?.source?.file ?? null,
      line: site?.source?.line ?? null,
      label: site
        ? `${site.tag.replace(/^(local|package):/, '')}（${site.kind}）`
        : id,
      entry: binding.entry
        ? {
            kind: binding.entry.kind,
            id: binding.entry.id,
            url: entryNode?.url ?? null,
          }
        : null,
    };
  }
  if (t.file) t.snippet = addSnippet(t.file, t.line);
  targets[id] = t;
  return t;
};

// ---- 台帳: 契約 ----
const contracts = {};
for (const name of readdirSync(join(root, 'e2e/ledger/contracts'))) {
  const file = `e2e/ledger/contracts/${name}`;
  for (const c of readJson(file)) {
    describeTarget(c.target);
    contracts[c.target] = {
      file,
      classification: c.classification,
      requirements: (c.requirements ?? []).map((r) => ({
        aspect: r.aspect,
        layers: r.layers,
        expectation: r.expectation,
        basis: r.basis ?? [],
        projects: [
          ...new Set(
            (r.executions ?? []).map((e) => e.project).filter(Boolean),
          ),
        ],
      })),
      notApplicable: c.notApplicable ?? [],
    };
  }
}

// ---- テスト: case を指しているテストを探す ----
const testsByCase = {};
const testsByCriteria = {};
const pushTest = (map, key, t) => {
  if (!map[key]) map[key] = [];
  map[key].push(t);
};
// 指定行から上へさかのぼり、test( / it( の行とその題名を探す
const findTestTitle = (lines, from) => {
  for (let i = from; i >= Math.max(0, from - 40); i--) {
    if (/\b(test|it)(\.\w+)*\s*\(/.test(lines[i])) {
      const joined = lines.slice(i, i + 4).join(' ');
      const m = joined.match(
        /\b(?:test|it)(?:\.\w+)*\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/,
      );
      return { line: i + 1, title: m ? m[2] : '(題名を読めません)' };
    }
  }
  return { line: from + 1, title: '(題名を読めません)' };
};
const testFiles = [
  ...walk('e2e', (p) => /\.spec\.ts$/.test(p)),
  ...walk('.storybook/tests', (p) => /\.spec\.ts$/.test(p)),
  ...walk('src', (p) => /\.test\.tsx?$/.test(p)),
  ...walk('tests', (p) => /\.test\.tsx?$/.test(p)),
];
for (const file of testFiles) {
  const lines = linesOf(file);
  if (!lines) continue;
  const layer = file.startsWith('.storybook/')
    ? 'storybook'
    : file.startsWith('e2e/')
      ? 'browser'
      : /integration\.test/.test(file)
        ? 'integration'
        : 'unit';
  lines.forEach((l, i) => {
    const caseIds = [
      ...[...l.matchAll(/@case:([\w-]+)/g)].map((m) => m[1]),
      ...[...l.matchAll(/caseId:\s*['"]([\w-]+)['"]/g)].map((m) => m[1]),
    ];
    for (const caseId of caseIds) {
      const { line, title } = findTestTitle(lines, i);
      pushTest(testsByCase, caseId, {
        file,
        line,
        title,
        layer,
        snippet: addSnippet(file, line, 0, 24),
      });
    }
    // 計画中の結び付け（meta: { criteria: [...] }）。入ればそのまま拾う
    const crit = l.match(/criteria:\s*\[([^\]]*)\]/);
    if (crit) {
      for (const m of crit[1].matchAll(/['"]([\w.-]+)['"]/g)) {
        const { line, title } = findTestTitle(lines, i);
        pushTest(testsByCriteria, m[1], {
          file,
          line,
          title,
          layer,
          snippet: addSnippet(file, line, 0, 24),
        });
      }
    }
  });
}

// ---- 台帳: シナリオと case ----
const scenarios = [];
for (const name of readdirSync(join(root, 'e2e/ledger/scenarios'))) {
  const file = `e2e/ledger/scenarios/${name}`;
  for (const s of readJson(file)) {
    scenarios.push({
      scenarioId: s.scenarioId,
      title: s.title,
      file,
      cases: (s.cases ?? []).map((c) => {
        for (const ch of c.checks ?? []) describeTarget(ch.target);
        return {
          caseId: c.caseId,
          title: c.title,
          status: c.status,
          layer: c.layer,
          fixture: c.fixture ?? null,
          roles: c.roles ?? [],
          checks: (c.checks ?? []).map((ch) => ({
            target: ch.target,
            aspect: ch.aspect,
            layer: ch.layer,
          })),
          projects: [
            ...new Set(
              (c.executions ?? []).map((e) => e.project).filter(Boolean),
            ),
          ],
          variants: [
            ...new Set(
              (c.executions ?? []).map((e) => e.variant).filter(Boolean),
            ),
          ],
          satisfies: c.satisfies ?? [],
          tests: testsByCase[c.caseId] ?? [],
        };
      }),
    });
  }
}

// ---- 不足（pending）: 入口ごとに数える ----
const pendingByTarget = {};
for (const item of readJson('e2e/ledger/pending-baseline.json').items ?? []) {
  const t = item.deficiency?.target;
  if (!t) continue;
  if (!pendingByTarget[t]) pendingByTarget[t] = [];
  pendingByTarget[t].push({
    aspect: item.deficiency.aspect,
    layer: item.deficiency.layer,
    caseId: item.deficiency.caseId,
  });
}

const data = {
  generatedAt: new Date().toISOString(),
  repo: 'kotyabuchi-labs/scenario-manager',
  branch: git('rev-parse --abbrev-ref HEAD'),
  commit: git('rev-parse HEAD'),
  dirty: git('status --porcelain') !== '',
  docs,
  scenarios,
  contracts,
  targets,
  pendingByTarget,
  testsByCriteria,
  snippets,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'data.json'), JSON.stringify(data));
copyFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'index.html'),
  join(outDir, 'index.html'),
);
const count = (a) => a.reduce((n, d) => n + d.criteria.length, 0);
console.log(
  `docs=${docs.length} criteria=${count(docs)} scenarios=${scenarios.length} cases=${scenarios.reduce((n, s) => n + s.cases.length, 0)} targets=${Object.keys(targets).length} snippets=${Object.keys(snippets).length}`,
);
console.log(`→ ${rel(join(outDir, 'data.json'))}`);
