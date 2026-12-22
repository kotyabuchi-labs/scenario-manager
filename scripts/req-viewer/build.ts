// 要件定義書・E2E 台帳・テスト・実装の場所・関連する Issue を1つの JSON にまとめ、ビュワー（Artifact）に渡す。
// 使い方: pnpm req-viewer [出力フォルダ]（既定は test-results/req-viewer）
// 出力: <出力フォルダ>/index.html（ビュワー本体の写し）と data.json。このフォルダをそのまま Artifact に公開する

import { isNil } from 'ramda';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

import { contractSchema, scenarioSchema } from '../../e2e/ledger/schema';
import { baselineSchema } from '../e2e/baseline';
import { readRequirements } from '../e2e/criteria';
import {
  CRITERIA_PENDING_PATH,
  evaluateCriteriaCoverage,
  parseCriteriaPending,
} from '../e2e/criteriaCoverage';
import { readCriteriaLinks } from '../e2e/criteriaLinks';
import { inventorySchema } from '../e2e/inventorySchema';
import { loadLedgerWithLocations } from '../e2e/ledger';
import { collectStaticState } from '../e2e/staticGate';
import {
  alignFeatures,
  buildCoverage,
  buildFeatures,
  type DocEntry,
  featureOfDoc,
  type IssueSummary,
  linkDecisions,
  matchIssues,
} from './model';

import { execFileSync } from 'node:child_process';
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

import type { ScopedInput } from '../e2e/scopedCriteria';

const REPO = 'kotyabuchi-labs/scenario-manager';
const ISSUE_LIMIT = 1000;
const root = process.cwd();
const outDir = process.argv[2] ?? 'test-results/req-viewer';

const rel = (p: string) => relative(root, p).split(sep).join('/');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const readJson = (p: string): unknown => JSON.parse(read(p));
const run = (cmd: string, args: string[], timeout?: number) => {
  try {
    return execFileSync(cmd, args, {
      cwd: root,
      timeout,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
};
const git = (...args: string[]) => run('git', args) ?? '';

// ファイルの行を使い回すための読み込みキャッシュ
const fileLines = new Map<string, string[] | null>();
const linesOf = (file: string) => {
  if (!fileLines.has(file)) {
    try {
      fileLines.set(file, read(file).split(/\r?\n/));
    } catch {
      fileLines.set(file, null);
    }
  }
  return fileLines.get(file) ?? null;
};

// 抜粋: 指定行の前後をビュワーに埋め込み、GitHub に繋がらなくても中身を読めるようにする
type Snippet = { start: number; lines: string[] };
const snippets: Record<string, Snippet> = {};
const addSnippet = (
  file: string,
  line: number | null,
  before = 3,
  after = 14,
) => {
  const lines = linesOf(file);
  if (isNil(lines) || isNil(line)) return null;
  const key = `${file}:${line}`;
  if (isNil(snippets[key])) {
    const start = Math.max(1, line - before);
    const end = Math.min(lines.length, line + after);
    snippets[key] = { start, lines: lines.slice(start - 1, end) };
  }
  return key;
};

const walk = (
  dir: string,
  pred: (p: string) => boolean,
  acc: string[] = [],
): string[] => {
  let entries: string[] = [];
  try {
    entries = readdirSync(join(root, dir));
  } catch {
    return acc;
  }
  for (const name of entries) {
    if (name === 'node_modules' || name.startsWith('.next')) continue;
    const p = `${dir}/${name}`;
    if (statSync(join(root, p)).isDirectory()) walk(p, pred, acc);
    else if (pred(p)) acc.push(p);
  }
  return acc;
};

// ---- 要件定義書 ----
// 検査（scripts/e2e/criteria.ts）は項目の正しさを確かめる。ここでは表示のために、項目をそのまま（rejected などを含めて）読む
const blockItemSchema = z.looseObject({ id: z.string() });
const parseDoc = (file: string): DocEntry => {
  const text = read(file);
  const lines = text.split(/\r?\n/);
  const title = (lines.find((l) => l.startsWith('# ')) ?? file).replace(
    /^# /,
    '',
  );
  const meta: Record<string, string> = {};
  for (const l of lines.slice(0, 12)) {
    const m = l.match(/^- (状態|画面モック|関連する計画): (.+)$/);
    const [, key, value] = m ?? [];
    if (!isNil(key) && !isNil(value)) meta[key] = value.trim();
  }
  const criteria: DocEntry['criteria'] = [];
  const decisions: DocEntry['decisions'] = [];
  let section = '';
  let block: { kind: string; start: number; body: string[] } | null = null;
  lines.forEach((l, i) => {
    if (isNil(block) && /^#{2,3} /.test(l)) section = l.replace(/^#+ /, '');
    const open = l.match(/^```(criteria|decisions)\s*$/);
    const blockKind = open?.[1];
    if (isNil(block) && !isNil(blockKind)) {
      block = { kind: blockKind, start: i + 1, body: [] };
      return;
    }
    if (isNil(block)) return;
    if (l.trim() !== '```') {
      block.body.push(l);
      return;
    }
    let items: unknown = [];
    try {
      items = parseYaml(block.body.join('\n'), { schema: 'failsafe' }) ?? [];
    } catch (e) {
      console.warn(
        `${file}:${block.start} の YAML を読めません: ${e instanceof Error ? e.message : e}`,
      );
    }
    // 項目は書いた順に並ぶので、前の項目の行より後ろから、`id:` の行を完全一致で探す
    // （前方一致だと `a.b` が `a.b.c` の行に当たり、カードが重なる）
    let searchFrom = 0;
    for (const raw of Array.isArray(items) ? items : []) {
      const parsed = blockItemSchema.safeParse(raw);
      if (!parsed.success) continue;
      const item = parsed.data;
      const current = block;
      const idLine = new RegExp(
        `^\\s*-?\\s*id:\\s*["']?${item.id.replace(/[.*+?^${}()|[\]-]/g, '\\$&')}["']?\\s*$`,
      );
      const found = current.body.findIndex(
        (b, i) => i >= searchFrom && idLine.test(b),
      );
      const offset = found === -1 ? searchFrom : found;
      searchFrom = offset + 1;
      const line = current.start + 1 + offset;
      if (current.kind === 'criteria')
        criteria.push({ ...item, section, line });
      else decisions.push({ ...item, section, line });
    }
    block = null;
  });
  return {
    file,
    title,
    feature: '',
    status: meta.状態 ?? null,
    mock: meta.画面モック ?? null,
    plan: meta.関連する計画 ?? null,
    format: criteria.length || decisions.length ? 'new' : 'old',
    markdown: text,
    criteria,
    decisions,
  };
};

const docs = alignFeatures(
  readdirSync(join(root, '.claude/requirements'))
    .filter((n) => /^requirements-.+\.md$/.test(n))
    .sort()
    .map((n) => parseDoc(`.claude/requirements/${n}`))
    .map((d) => ({ ...d, feature: featureOfDoc(d) })),
);

// ---- 台帳: 入口（target）の場所 ----
const inventory = inventorySchema.parse(
  readJson('e2e/ledger/inventory.generated.json'),
);
const nodeById = new Map(inventory.nodes.map((n) => [n.id, n]));
const siteById = new Map(
  (inventory.surfaceAnalysis?.sites ?? []).map((s) => [s.id, s]),
);
const bindingById = new Map(
  (inventory.surfaceAnalysis?.bindings ?? []).map((b) => [b.id, b]),
);

type Target = {
  id: string;
  kind: string;
  file: string | null;
  line: number | null;
  label: string;
  entry?: { kind: string; id: string; url: string | null } | null;
  snippet?: string | null;
};
const targets: Record<string, Target> = {};
const describeTarget = (id: string) => {
  if (targets[id]) return targets[id];
  let t: Target = {
    id,
    kind: id.split(':')[0] ?? id,
    file: null,
    line: null,
    label: id,
  };
  const node = nodeById.get(id);
  if (node) {
    const url = 'url' in node && typeof node.url === 'string' ? node.url : null;
    t = {
      ...t,
      kind: node.kind,
      file: node.source?.file ?? null,
      line: node.source?.line ?? null,
      label: url ? `${node.kind} ${url}` : id.replace(/^[a-z]+:/, ''),
    };
  }
  const binding = bindingById.get(id);
  if (binding) {
    const site = siteById.get(binding.siteId);
    const entryNode =
      binding.entry?.kind === 'product' ? nodeById.get(binding.entry.id) : null;
    const entryUrl =
      entryNode && 'url' in entryNode && typeof entryNode.url === 'string'
        ? entryNode.url
        : null;
    t = {
      ...t,
      kind: 'surface',
      file: site?.source?.file ?? null,
      line: site?.source?.line ?? null,
      label: site
        ? `${site.tag.replace(/^(local|package):/, '')}（${site.kind}）`
        : id,
      entry: binding.entry
        ? { kind: binding.entry.kind, id: binding.entry.id, url: entryUrl }
        : null,
    };
  }
  if (t.file) t.snippet = addSnippet(t.file, t.line);
  targets[id] = t;
  return t;
};

// ---- 台帳: 契約 ----
const contracts: Record<string, unknown> = {};
for (const name of readdirSync(join(root, 'e2e/ledger/contracts'))) {
  const file = `e2e/ledger/contracts/${name}`;
  for (const c of z.array(contractSchema).parse(readJson(file))) {
    describeTarget(c.target);
    contracts[c.target] = {
      file,
      classification: c.classification,
      requirements: c.requirements.map((r) => ({
        aspect: r.aspect,
        layers: r.layers,
        expectation: r.expectation,
        basis: r.basis,
        projects: [...new Set(r.executions.map((e) => e.project))],
        commonCriteria: r.commonCriteria ?? [],
      })),
      notApplicable: c.notApplicable,
      commonCriteriaNotApplicable: c.commonCriteriaNotApplicable ?? [],
    };
  }
}

// ---- テスト ----
type TestRef = {
  file: string;
  line: number;
  title: string;
  layer: string;
  snippet: string | null;
};
const testsByCase: Record<string, TestRef[]> = {};
const testsByCriteria: Record<string, TestRef[]> = {};
const pushTest = (map: Record<string, TestRef[]>, key: string, t: TestRef) => {
  map[key] = [...(map[key] ?? []), t];
};
// 指定行から上へさかのぼり、test( / it( の行とその題名を探す
const findTestTitle = (lines: string[], from: number) => {
  for (let i = from; i >= Math.max(0, from - 40); i--) {
    if (/\b(test|it)(\.\w+)*\s*\(/.test(lines[i] ?? '')) {
      const joined = lines.slice(i, i + 4).join(' ');
      const m = joined.match(
        /\b(?:test|it)(?:\.\w+)*\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/,
      );
      return { line: i + 1, title: m?.[2] ?? '(題名を読めません)' };
    }
  }
  return { line: from + 1, title: '(題名を読めません)' };
};
// case を指すテスト（spec の tag と統合テストの meta.ledger）は、tag の行を手がかりに拾う
const caseTestFiles = [
  ...walk('e2e', (p) => /\.spec\.ts$/.test(p)),
  ...walk('.storybook/tests', (p) => /\.spec\.ts$/.test(p)),
  ...walk('src', (p) => /\.test\.tsx?$/.test(p)),
  ...walk('tests', (p) => /\.test\.tsx?$/.test(p)),
];
for (const file of caseTestFiles) {
  const lines = linesOf(file);
  if (isNil(lines)) continue;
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
    ].filter((id): id is string => !isNil(id));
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
  });
}
// criteria を指すテスト（meta.criteria）は、品質ゲートと同じ読み方で拾う
const criteriaLinks = readCriteriaLinks(root);
for (const link of criteriaLinks.links) {
  pushTest(testsByCriteria, link.id, {
    file: link.file,
    line: link.line,
    title: link.name,
    layer: link.layer,
    snippet: addSnippet(link.file, link.line, 0, 24),
  });
}

// ---- 台帳: シナリオと case ----
const scenarios = readdirSync(join(root, 'e2e/ledger/scenarios')).flatMap(
  (name) => {
    const file = `e2e/ledger/scenarios/${name}`;
    return z
      .array(scenarioSchema)
      .parse(readJson(file))
      .map((s) => ({
        scenarioId: s.scenarioId,
        title: s.title,
        file,
        cases: s.cases.map((c) => {
          for (const ch of c.checks) describeTarget(ch.target);
          return {
            caseId: c.caseId,
            title: c.title,
            status: c.status,
            layer: c.layer,
            fixture: c.fixture,
            roles: c.roles,
            checks: c.checks,
            projects: [...new Set(c.executions.map((e) => e.project))],
            variants: [
              ...new Set(
                c.executions
                  .map((e) => e.variant)
                  .filter((v): v is string => !isNil(v)),
              ),
            ],
            satisfies: c.satisfies ?? [],
            tests: testsByCase[c.caseId] ?? [],
          };
        }),
      }));
  },
);

// ---- 不足（pending）: 入口ごとに数える ----
type PendingRef = {
  aspect: string;
  layer: string | null;
  caseId: string | null;
};
const pendingByTarget: Record<string, PendingRef[]> = {};
for (const item of baselineSchema.parse(
  readJson('e2e/ledger/pending-baseline.json'),
).items) {
  if (item.category !== 'deficiency') continue;
  const { target, aspect, layer, caseId } = item.deficiency;
  pendingByTarget[target] = [
    ...(pendingByTarget[target] ?? []),
    { aspect, layer, caseId },
  ];
}

// ---- criteria の不足（テストに結んでいない active な criteria） ----
const criteriaPending = parseCriteriaPending(
  JSON.stringify(readJson(CRITERIA_PENDING_PATH)),
);
for (const row of criteriaPending.scoped) describeTarget(row.target);

// ---- 関連する Issue（gh で取れなければ Issue なしで作る） ----
const issueListSchema = z.array(
  z.object({
    number: z.number(),
    title: z.string(),
    state: z.string(),
    url: z.string(),
    body: z.string().nullable(),
    labels: z.array(z.object({ name: z.string() })),
  }),
);
// lefthook の pre-commit でも流れるので、gh が応答しないときに待ち続けない
const ISSUE_TIMEOUT_MS = 15_000;
const fetchIssues = () => {
  const out = run(
    'gh',
    [
      'issue',
      'list',
      '--repo',
      REPO,
      '--state',
      'all',
      '--limit',
      String(ISSUE_LIMIT),
      '--json',
      'number,title,state,url,body,labels',
    ],
    ISSUE_TIMEOUT_MS,
  );
  if (isNil(out)) {
    console.warn('gh で Issue を取得できないため、Issue なしで作ります');
    return null;
  }
  let json: unknown;
  try {
    json = JSON.parse(out);
  } catch {
    console.warn('gh の出力を JSON として読めないため、Issue なしで作ります');
    return null;
  }
  const parsed = issueListSchema.safeParse(json);
  if (!parsed.success) {
    console.warn('gh の出力の形が想定と違うため、Issue なしで作ります');
    return null;
  }
  if (parsed.data.length >= ISSUE_LIMIT)
    console.warn(
      `Issue が ${ISSUE_LIMIT} 件を超えたため、古い Issue が漏れています。ISSUE_LIMIT を増やしてください`,
    );
  return parsed.data;
};
const rawIssues = fetchIssues();
const issueMatch = matchIssues(
  (rawIssues ?? []).map((i) => ({
    number: i.number,
    body: `${i.title}\n${i.body ?? ''}`,
  })),
  docs,
);
const issues: Record<number, IssueSummary> = {};
for (const i of rawIssues ?? []) {
  issues[i.number] = {
    number: i.number,
    title: i.title,
    state: i.state,
    url: i.url,
    labels: i.labels.map((l) => l.name),
  };
}

// ---- テストとの結び付き: 品質ゲートと同じ判定で、数える結び付けのある criteria を出す ----
const requirements = readRequirements(root);
const { ledger } = await loadLedgerWithLocations(root);
let scopedInput: ScopedInput = { inventory, ledger, registrations: [] };
// 対象別caseがある場合だけ、ゲートと同じrunner列挙で現時点の登録を確認する。
// 列挙できない環境では、保存済みの不足一覧にないことを証拠として数えない。
if (
  ledger.scenarios.some((scenario) =>
    scenario.cases.some((item) =>
      item.checks.some((check) => check.commonCriteria?.length),
    ),
  )
) {
  try {
    const current = await collectStaticState(root);
    if (current.criteriaState.scopedInput)
      scopedInput = current.criteriaState.scopedInput;
  } catch (error) {
    console.warn('共通要件の実行登録を確認できませんでした', error);
  }
}
const gate = evaluateCriteriaCoverage(
  {
    requirements,
    testLinks: criteriaLinks,
    scopedInput,
    caseLinks: scenarios.flatMap((s) =>
      s.cases.flatMap((c) =>
        c.satisfies.map((id) => ({
          id,
          file: s.file,
          caseId: c.caseId,
          layer: c.layer,
          status: c.status,
        })),
      ),
    ),
  },
  // 比較元を今と同じにして、降格の検査を起こさない（ビュワーは今の状態だけを見る）
  { requirements, pending: undefined },
);
const counted = gate.criteria.filter(({ id, scope, links }) =>
  isNil(scope)
    ? links.some((l) => l.counts)
    : !gate.pending.ids.includes(id) &&
      !gate.issues.some(({ code }) => code === 'INVALID_SCOPED_CRITERIA'),
);
for (const row of gate.scoped) describeTarget(row.target);
// 結び付けはあるが、ゲートが数えないもの（case が planned、invariant・authorization を integration 以外で確かめている）
const uncounted = gate.criteria
  .filter(({ links }) => links.length > 0 && !links.some((l) => l.counts))
  .map(({ id }) => id);
const coverage = {
  ...buildCoverage(docs, {
    counted: new Set(counted.map(({ id }) => id)),
    pending: new Set(criteriaPending.ids),
  }),
  uncounted,
};

const data = {
  generatedAt: new Date().toISOString(),
  repo: REPO,
  branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
  commit: git('rev-parse', 'HEAD'),
  dirty: git('status', '--porcelain') !== '',
  docs,
  features: buildFeatures(docs),
  coverage,
  decisionLinks: linkDecisions(docs),
  scenarios,
  contracts,
  targets,
  pendingByTarget,
  scopedCriteriaPending: criteriaPending.scoped,
  scopedCriteria: gate.scoped,
  testsByCriteria,
  issuesFetched: !isNil(rawIssues),
  issues,
  issuesByCriterion: issueMatch.byCriterion,
  issuesByDoc: issueMatch.byDoc,
  snippets,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'data.json'), JSON.stringify(data));
copyFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'index.html'),
  join(outDir, 'index.html'),
);
const count = docs.reduce((n, d) => n + d.criteria.length, 0);
console.log(
  `docs=${docs.length} criteria=${count} scenarios=${scenarios.length} cases=${scenarios.reduce((n, s) => n + s.cases.length, 0)} targets=${Object.keys(targets).length} issues=${isNil(rawIssues) ? '取得できません' : rawIssues.length} snippets=${Object.keys(snippets).length}`,
);
console.log(`→ ${rel(join(outDir, 'data.json'))}`);
