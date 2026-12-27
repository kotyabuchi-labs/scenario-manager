// 要件定義書・E2E 台帳・テスト・実装の場所・関連する Issue を1つの JSON にまとめ、ビュワー（Artifact）に渡す。
// 使い方: pnpm req-viewer [出力フォルダ]（既定は test-results/req-viewer）
// 出力: <出力フォルダ>/index.html（ビュワー本体の写し）・diff.js（diff.ts の型を外したもの）・data.json。このフォルダをそのまま Artifact に公開する

import { isNil } from 'ramda';
import ts from 'typescript';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

import { contractSchema, scenarioSchema } from '../../e2e/ledger/schema';
import { baselineSchema } from '../e2e/baseline';
import {
  COMMON_CRITERIA_DIR,
  COMMON_PENDING_PATH,
  readCommonTargets,
  readCommonTargetsFrom,
} from '../e2e/commonCriteria';
import { readRequirements, readRequirementsFrom } from '../e2e/criteria';
import {
  evaluateCriteriaCoverage,
  readCriteriaPending,
} from '../e2e/criteriaCoverage';
import { readCriteriaLinks } from '../e2e/criteriaLinks';
import { INVENTORY_OUTPUT } from '../e2e/inventory';
import { inventorySchema } from '../e2e/inventorySchema';
import { buildAudit } from './audit';
import { compareDocs } from './diff';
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
import { readResults } from './results';

import { execFile, execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const REPO = 'kotyabuchi-labs/scenario-manager';
const ISSUE_LIMIT = 1000;
const root = process.cwd();
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: 'string' },
    'unit-report': { type: 'string' },
    verification: { type: 'string' },
  },
});
const outDir = positionals[0] ?? 'test-results/req-viewer';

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
const parseDoc = (file: string, text: string): DocEntry => {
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

const REQUIREMENTS_DIR = '.claude/requirements';
const isRequirementsDoc = (name: string) => /^requirements-.+\.md$/.test(name);
const docs = alignFeatures(
  readdirSync(join(root, REQUIREMENTS_DIR))
    .filter(isRequirementsDoc)
    .sort()
    .map((n) => `${REQUIREMENTS_DIR}/${n}`)
    .map((file) => parseDoc(file, read(file)))
    .map((d) => ({ ...d, feature: featureOfDoc(d) })),
);

// ---- 要件の変更: 過去の時点の要件定義書と、今のファイルを比べる ----
// 比較元は、最後のコミット・develop から分かれた時点・要件を変えた最近のコミット（PR）の直前。
// develop に取り込んだあとも、どの PR で何が変わったかを追えるようにする
const HISTORY_LIMIT = 10;
type Base = {
  /** history は「そのコミットの前」、commit は「そのコミット」と比べる */
  kind: 'commit' | 'history';
  commit: string;
  label: string;
  date: string | null;
};
const historyBases = () =>
  git(
    'log',
    '--first-parent',
    `--max-count=${HISTORY_LIMIT}`,
    '--date=short',
    '--format=%P%x1f%ad%x1f%s%x1f%b%x1e',
    'HEAD',
    '--',
    REQUIREMENTS_DIR,
  )
    .split('\x1e')
    .flatMap((entry): Base[] => {
      const [parents = '', date, subject = '', body = ''] = entry
        .trim()
        .split('\x1f');
      const commit = parents.split(' ')[0];
      if (isNil(commit) || commit === '') return [];
      // PR のマージは、件名（Merge pull request #N from …）より本文の1行目の題名のほうが分かりやすい
      const pr = subject.match(/^Merge pull request (#\d+)/)?.[1];
      const prTitle = body.trim().split('\n')[0];
      const label =
        !isNil(pr) && !isNil(prTitle) && prTitle !== ''
          ? `${pr} ${prTitle}`
          : subject;
      return [{ kind: 'history', commit, label, date: date ?? null }];
    });
const headCommit = git('rev-parse', 'HEAD');
const developFork = git('merge-base', 'origin/develop', 'HEAD');
const candidates: Base[] = [
  { kind: 'commit', commit: headCommit, label: '最後のコミット', date: null },
  ...(developFork === ''
    ? []
    : [
        {
          kind: 'commit' as const,
          commit: developFork,
          label: 'develop から分かれた時点',
          date: null,
        },
      ]),
  ...historyBases(),
];
// git の起動は1回ごとに時間がかかるので、時点ごとの一覧は並行して取る
const execFileAsync = promisify(execFile);
const treeOf = async (commit: string) => {
  // 要件定義書のフォルダがまだ無かった時点では、何も出ない
  const { stdout } = await execFileAsync(
    'git',
    ['ls-tree', commit, '--', `${REQUIREMENTS_DIR}/`],
    { cwd: root },
  );
  return stdout.trim();
};
const trees = await Promise.all(
  candidates.map(async (base) => ({ base, tree: await treeOf(base.commit) })),
);
// 要件定義書の中身が同じ時点は、比べた結果も同じなので先のものだけを残す
const bases = trees.filter(
  ({ tree }, i) => trees.findIndex((t) => t.tree === tree) === i,
);

// 同じ版の文書は時点をまたいで何度も出るので、blob ごとに1回だけ、まとめて読む
const readBlobs = (hashes: string[]) => {
  const texts = new Map<string, string>();
  if (hashes.length === 0) return texts;
  const out = execFileSync('git', ['cat-file', '--batch'], {
    cwd: root,
    input: `${hashes.join('\n')}\n`,
    maxBuffer: 64 * 1024 * 1024,
  });
  let offset = 0;
  for (const hash of hashes) {
    // 1件は「<hash> blob <バイト数>\n<中身>\n」
    const headerEnd = out.indexOf('\n', offset);
    const size = Number(out.toString('utf8', offset, headerEnd).split(' ')[2]);
    texts.set(hash, out.toString('utf8', headerEnd + 1, headerEnd + 1 + size));
    offset = headerEnd + 1 + size + 1;
  }
  return texts;
};
const baseFiles = bases.map(({ base, tree }) => ({
  base,
  files: tree.split('\n').flatMap((row) => {
    const [, blob, file] = row.match(/^\d+ blob (\w+)\t(.+)$/) ?? [];
    return isNil(blob) || isNil(file) || !isRequirementsDoc(basename(file))
      ? []
      : [{ blob, file }];
  }),
}));
const blobTexts = readBlobs([
  ...new Set(baseFiles.flatMap(({ files }) => files.map((f) => f.blob))),
]);
const parsedBlobs = new Map<string, DocEntry>();
const docOfBlob = ({ blob, file }: { blob: string; file: string }) => {
  const key = `${blob}:${file}`;
  const doc = parsedBlobs.get(key) ?? parseDoc(file, blobTexts.get(blob) ?? '');
  parsedBlobs.set(key, doc);
  return doc;
};
// 本文の前後は画面で比べる。同じ版を何度も入れないよう、前の本文は blob、今の本文はファイル名で引く
const bodies: Record<string, string> = {};
const changes = baseFiles.map(({ base, files }) => {
  const blobByFile = new Map(files.map((f) => [f.file, f.blob]));
  const diff = compareDocs(
    files.map(docOfBlob),
    docs,
    (file) => blobByFile.get(file) ?? file,
  );
  Object.assign(bodies, diff.bodies);
  return { ...base, docs: diff.docs };
});

// ---- 台帳: 入口（target）の場所 ----
// 目録はコミットしない手元の書き出し。抽出は数分かかりコミットのフックを止めるため、
// 無い・古い形で読めないときは作り直さず、場所なしで続けて警告する。
const readInventory = () => {
  try {
    return inventorySchema.parse(readJson(INVENTORY_OUTPUT));
  } catch {
    process.stderr.write(
      `${INVENTORY_OUTPUT} を読めないため、入口の場所を表示しません。pnpm e2e:ledger:update で作り直してください\n`,
    );
    return null;
  }
};
const inventory = readInventory();
const nodeById = new Map((inventory?.nodes ?? []).map((n) => [n.id, n]));
const siteById = new Map(
  (inventory?.surfaceAnalysis.sites ?? []).map((s) => [s.id, s]),
);
const bindingById = new Map(
  (inventory?.surfaceAnalysis.bindings ?? []).map((b) => [b.id, b]),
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
      })),
      notApplicable: c.notApplicable,
    };
  }
}

// ---- テスト ----
const results = readResults(root, values['unit-report'], values.verification);
type TestRef = {
  result?: ReturnType<typeof results.unit>;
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
    result: results.unit({
      file: link.file,
      line: link.line,
      title: link.name,
    }),
    layer: link.layer,
    snippet: addSnippet(link.file, link.line, 0, 24),
  });
}

// 共通要件の証拠（meta.commonEvidence）は、台帳が指す ID ごとに引く
const testsByEvidence: Record<string, TestRef[]> = {};
for (const link of criteriaLinks.evidence) {
  pushTest(testsByEvidence, link.id, {
    file: link.file,
    line: link.line,
    title: link.name,
    result: results.unit({
      file: link.file,
      line: link.line,
      title: link.name,
    }),
    layer: link.layer,
    snippet: addSnippet(link.file, link.line, 0, 24),
  });
}

// ---- 台帳: シナリオと case ----
const cases: Parameters<typeof buildAudit>[0]['cases'] = new Map();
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
          cases.set(c.caseId, {
            item: c,
            file,
            tests: testsByCase[c.caseId] ?? [],
          });
          for (const ch of c.checks) describeTarget(ch.target);
          return {
            caseId: c.caseId,
            title: c.title,
            status: c.status,
            result: results.scenario(c),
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
const criteriaPending = Object.values(readCriteriaPending(root) ?? {}).flat();

// ---- 共通要件: 入口ごとの判定と、確かめていない要件・条件 ----
// 実行登録との照合は静的ゲートが行い、確かめていないものは保存済みの不足に残る
const commonTargets = readCommonTargets(root);
const commonPending = z
  .object({ targets: z.record(z.string(), z.array(z.string())) })
  .parse(readJson(COMMON_PENDING_PATH)).targets;
for (const target of new Set([
  ...commonTargets.map((entry) => entry.target),
  ...Object.keys(commonPending),
]))
  describeTarget(target);
const pendingCommonIds = new Set(
  Object.values(commonPending)
    .flat()
    .map((key) => key.split('#')[0] ?? key),
);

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
const gate = evaluateCriteriaCoverage(
  {
    requirements,
    testLinks: criteriaLinks,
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
const missingRefs = new Set(
  Object.values(gate.pending)
    .flat()
    .map((ref) => ref.split('#')[0] ?? ref),
);
const conditionChecks = Object.fromEntries(
  gate.criteria.filter((c) => c.checks.length > 0).map((c) => [c.id, c.checks]),
);
const counted = gate.criteria.filter(({ id, scope }) =>
  isNil(scope) ? !missingRefs.has(id) : !pendingCommonIds.has(id),
);
// 結び付けはあるが、ゲートが数えないもの（case が planned、invariant・authorization を integration 以外で確かめている）
const uncounted = gate.criteria
  .filter(({ links }) => links.length > 0 && !links.some((l) => l.counts))
  .map(({ id }) => id);
const coverage = {
  conditionChecks,
  ...buildCoverage(docs, {
    counted: new Set(counted.map(({ id }) => id)),
    pending: new Set([
      ...criteriaPending.map((ref) => ref.split('#')[0] ?? ref),
      ...pendingCommonIds,
    ]),
  }),
  uncounted,
};

// 作業ツリーと比較する要件の版をコミットに固定する。
const revision = values.base
  ? git('rev-parse', '--verify', '--end-of-options', `${values.base}^{commit}`)
  : developFork || headCommit;
if (!revision) throw new Error('要件の比較元を解決できません');
// pre-commit でも呼ぶため、比較元の文書と共通台帳を1回の cat-file にまとめる。
const baselineFiles = new Map<string, string>();
const tree = execFileSync(
  'git',
  [
    'ls-tree',
    revision,
    '--',
    `${REQUIREMENTS_DIR}/`,
    `${COMMON_CRITERIA_DIR}/`,
  ],
  { cwd: root, encoding: 'utf8' },
);
for (const row of tree.split('\n')) {
  const [, hash, file] = row.match(/^\d+ blob (\w+)\t(.+)$/) ?? [];
  if (hash && file) baselineFiles.set(file, hash);
}
const missing = readBlobs([
  ...new Set(
    [...baselineFiles.values()].filter((hash) => !blobTexts.has(hash)),
  ),
]);
const namesIn = (dir: string) =>
  [...baselineFiles.keys()]
    .filter((file) => dirname(file) === dir)
    .map((file) => basename(file));
const contentsOf = (file: string) => {
  const hash = baselineFiles.get(file);
  const contents = hash && (blobTexts.get(hash) ?? missing.get(hash));
  if (isNil(contents)) throw new Error(`${file} の比較元が読めません`);
  return contents;
};
const comparison = readRequirementsFrom({
  names: () => namesIn(REQUIREMENTS_DIR),
  read: contentsOf,
});
if (comparison.problems.length)
  throw new Error(
    `比較元の要件を読めません: ${comparison.problems[0]?.message}`,
  );
const audit = {
  revision,
  generatedAt: new Date().toISOString(),
  commit: headCommit,
  issues: gate.issues,
  verification: values.verification ?? null,
  unitReport: values['unit-report'] ? basename(values['unit-report']) : null,
  ...buildAudit({
    docs,
    criteria: gate.criteria,
    previous: comparison.entries.flatMap((entry) =>
      entry.kind === 'decision' || entry.status !== 'active' ? [] : [entry],
    ),
    previousTargets: readCommonTargetsFrom(
      namesIn(COMMON_CRITERIA_DIR),
      contentsOf,
    ),
    targets: commonTargets,
    pending: commonPending,
    cases,
    units: criteriaLinks.evidence,
    results,
  }),
};
const data = {
  audit,
  generatedAt: audit.generatedAt,
  repo: REPO,
  // ビュワーが worktree の一覧を取る場所。git はメインを必ず先頭に出す
  main: git('worktree', 'list', '--porcelain')
    .split(/\r?\n/)[0]
    ?.replace(/^worktree /, ''),
  branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
  commit: headCommit,
  dirty: git('status', '--porcelain') !== '',
  docs,
  changes: { bases: changes, bodies },
  features: buildFeatures(docs),
  coverage,
  decisionLinks: linkDecisions(docs),
  scenarios,
  contracts,
  targets,
  pendingByTarget,
  testsByCriteria,
  commonTargets,
  commonPending,
  testsByEvidence,
  issuesFetched: !isNil(rawIssues),
  issues,
  issuesByCriterion: issueMatch.byCriterion,
  issuesByDoc: issueMatch.byDoc,
  snippets,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, 'audit.json'),
  `${JSON.stringify(audit, null, 2)}\n`,
);
writeFileSync(join(outDir, 'data.json'), JSON.stringify(data));
const viewerDir = dirname(fileURLToPath(import.meta.url));
copyFileSync(join(viewerDir, 'index.html'), join(outDir, 'index.html'));
writeFileSync(
  join(outDir, 'diff.js'),
  ts.transpileModule(readFileSync(join(viewerDir, 'diff.ts'), 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText,
);
const count = docs.reduce((n, d) => n + d.criteria.length, 0);
console.log(
  `docs=${docs.length} criteria=${count} scenarios=${scenarios.length} cases=${scenarios.reduce((n, s) => n + s.cases.length, 0)} targets=${Object.keys(targets).length} issues=${isNil(rawIssues) ? '取得できません' : rawIssues.length} snippets=${Object.keys(snippets).length}`,
);
console.log(
  `変更: ${changes.map((c) => `${c.label}から ${c.docs.length} 文書`).join(' / ')}`,
);
console.log(`→ ${rel(join(outDir, 'data.json'))}`);
