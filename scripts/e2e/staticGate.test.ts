import { isNil } from 'ramda';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { baselineDigest, pendingKey, serializeBaseline } from './baseline';
import { serializeCommonPending } from './commonCriteria';
import { emptyCommonCoverage } from './fixtures/commonCriteria';
import {
  behaviorRequirementsFixture,
  CRITERIA_ID_FIXTURE,
  emptyCriteriaCoverage,
  emptyCriteriaState,
  REQUIREMENTS_FILE_FIXTURE,
} from './fixtures/criteria';
import { surfaceLedgerFixture } from './fixtures/surfaceLedger';
import { readArtifact, writeArtifact } from './ledgerArtifacts';
import { runLedgerCheck } from './ledgerCheck';
import { pendingAdditionsDigest } from './ledgerRebaseline';
import { refreshLedger } from './ledgerRefresh';
import { legacyKey } from './legacy';
import { ARTIFACTS, checkStaticState, collectStaticState } from './staticGate';

import { execFileSync } from 'node:child_process';
import { lstatSync, realpathSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

import type { StaticState } from './staticGate';

// 旧coreゲートを独立検査。UI移行の実境界はsurfaceGate.test.tsとledgerSurfaceRefresh.test.tsで検査する。
vi.mock('./surfaceGate', async (original) => ({
  ...(await original<typeof import('./surfaceGate')>()),
  checkSurfaceState: async () => ({
    receipt: surfaceLedgerFixture().receipt,
    addedDiagnostics: [],
  }),
}));

// Playwrightの列挙は子プロセスの起動が重い（1回で3つ起動する）。ケースの多くは台帳やsrcだけを変えるため、
// 列挙の入力（configとspec。下の除外以外の全ファイル）と引数が前回と同じなら、前回の実際の列挙結果を返す。
// fixtureのspecは@playwright/testしかimportしないので、src・scripts・台帳は列挙に影響しない。
// configやspecが@playwright/test以外をimportし始めたらこの前提が崩れるため、その場合は失敗させる。
// 列挙結果のpathはroot相対なので、複製したfixture間でも同じ意味を持つ。失敗は使い回さない。
vi.mock('./discover', async (original) => {
  const actual = await original<typeof import('./discover')>();
  const { createHash } = await import('node:crypto');
  const { readdirSync, readFileSync } = await import('node:fs');
  const { join: joinPath, relative } = await import('node:path');
  const excluded = new Set([
    '.git',
    '.claude',
    'e2e/ledger',
    'scripts',
    'src',
    'test-results',
  ]);
  const inputDigest = (root: string) => {
    const hash = createHash('sha256');
    const visit = (directory: string) => {
      for (const entry of readdirSync(directory, { withFileTypes: true }).sort(
        (left, right) => left.name.localeCompare(right.name),
      )) {
        const path = joinPath(directory, entry.name);
        const name = relative(root, path).split('\\').join('/');
        if (excluded.has(name)) continue;
        if (entry.isDirectory()) visit(path);
        else {
          const bytes = readFileSync(path);
          const specifiers = [
            ...bytes
              .toString('utf8')
              .matchAll(/\b(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g),
          ].map(([, specifier]) => specifier);
          if (specifiers.some((specifier) => specifier !== '@playwright/test'))
            throw new Error(
              `列挙結果の使い回しは@playwright/test以外をimportしないfixtureが前提です: ${name}`,
            );
          hash.update(`${name}\0`).update(bytes).update('\0');
        }
      }
    };
    visit(root);
    return hash.digest('hex');
  };
  const results = new Map<string, ReturnType<typeof actual.discover>>();
  const discover: typeof actual.discover = (options) => {
    if (options.selection !== undefined) return actual.discover(options);
    const key = JSON.stringify([
      options.profile,
      options.config,
      options.setupProjects ?? null,
      inputDigest(options.root),
    ]);
    const result = results.get(key) ?? actual.discover(options);
    results.set(key, result);
    return result.then(
      (discovery) => structuredClone(discovery),
      (error: unknown) => {
        results.delete(key);
        throw error;
      },
    );
  };
  return { ...actual, discover };
});

// Windowsの高負荷時も、複数のguard付きcollectorと後始末の完了を待つ。
const STATIC_GATE_TIMEOUT_MS = 90_000;
const roots: string[] = [];
let seedRoot: string | undefined;
let seed: Awaited<ReturnType<typeof seedFixture>>;
let seedInitialization: Promise<void> | undefined;
const git = (root: string, ...args: string[]) =>
  execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    stdio: 'pipe',
  }).trim();
const write = async (root: string, file: string, text: string) => {
  await mkdir(dirname(join(root, file)), { recursive: true });
  await writeFile(join(root, file), text);
};
const json = async (root: string, file: string, value: unknown) =>
  write(root, file, `${JSON.stringify(value, null, 2)}\n`);
const commit = (root: string) => {
  git(root, 'add', '.');
  git(
    root,
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'core.hooksPath=',
    'commit',
    '--quiet',
    '-m',
    'fixture',
  );
  return git(root, 'rev-parse', 'HEAD');
};
const createFixtureRoot = async () => {
  await mkdir(resolve('test-results'), { recursive: true });
  return mkdtemp(resolve('test-results/static-gate-'));
};

const seedFixture = async (root: string) => {
  await write(root, '.gitignore', 'test-results/\n');
  await json(root, 'package.json', { type: 'module' });
  await json(root, 'scripts/e2e/db-test-files.json', {
    schemaVersion: 1,
    files: [],
    verifiedFiles: [],
    mockedFiles: [],
  });
  await json(root, 'tsconfig.json', {
    compilerOptions: {
      noLib: true,
      types: [],
      target: 'ESNext',
      module: 'ESNext',
      moduleResolution: 'Bundler',
    },
    include: ['src/**/*'],
  });
  await write(
    root,
    'src/app/page.tsx',
    'export default function Page() { return null; }',
  );
  await write(
    root,
    'playwright.legacy-local.config.ts',
    `export default { testDir: './specs' };`,
  );
  await write(
    root,
    'specs/main.spec.ts',
    `import { test } from '@playwright/test';\ntest('first', () => { throw new Error('must not execute'); });\ntest('second', () => {});`,
  );
  await write(
    root,
    '.storybook/playwright.config.ts',
    `export default { testDir: './tests' };`,
  );
  await write(
    root,
    '.storybook/tests/main.spec.ts',
    `import { test } from '@playwright/test';\ntest('story', () => {});`,
  );
  await write(
    root,
    'playwright.isolated.config.ts',
    `export default { testDir: './isolated-specs', projects: [{ name: 'chromium' }] };`,
  );
  await write(
    root,
    'isolated-specs/main.spec.ts',
    `import { test } from '@playwright/test'; test('isolated', () => { throw new Error('must not execute'); });`,
  );
  for (const file of [
    'profiles',
    'fixtures',
    'execution-groups',
    'exceptions',
    'contracts/home',
    'scenarios/home',
  ])
    await json(root, `e2e/ledger/${file}.json`, []);
  git(root, 'init', '--quiet', '--template=');
  const before = commit(root);
  // このfixtureの旧core成果物を作る。廃止済みv1 writerやUI初期化は実行しない。
  save(root, await collectStaticState(root));
  await json(root, ARTIFACTS.migrations, { schemaVersion: 1, entries: [] });
  const base = commit(root);
  const state = await collectStaticState(root);
  return { root, before, base, state };
};

const createFixture = async () => {
  const root = await createFixtureRoot();
  roots.push(root);
  // Git履歴と保存物はバイト単位で複製し、列挙時の一時ログは引き継がない。
  await cp(seed.root, root, {
    recursive: true,
    force: false,
    errorOnExist: true,
    filter: (source) => source !== join(seed.root, 'test-results'),
  });
  const { before, base } = seed;
  // 収集済みの値は相対位置と台帳データだけを持つ。ケースの変更は独立させる。
  const state = structuredClone(seed.state);
  const check = (
    current: StaticState = state,
    revision = base,
    approval?: string,
  ) =>
    checkStaticState({
      root,
      state: current,
      revisions: { base: revision, head: base },
      ...(approval ? { bootstrapApproval: approval } : {}),
    });
  return { root, before, base, state, check };
};
const save = (root: string, state: StaticState) => {
  writeArtifact(
    root,
    ARTIFACTS.legacy,
    `${JSON.stringify(state.legacy, null, 2)}\n`,
  );
  writeArtifact(root, ARTIFACTS.baseline, serializeBaseline(state.baseline));
  writeArtifact(
    root,
    ARTIFACTS.commonPending,
    serializeCommonPending(emptyCommonCoverage().pending),
  );
};

const removeFixture = async (root: string) => {
  const parent = resolve('test-results');
  if (dirname(root) !== parent) throw new Error('fixture削除先が不正です');
  // 従来のforce削除と同じく、既に回収されたrootは処理済みとする。
  const directory = lstatSync(root, { throwIfNoEntry: false });
  if (isNil(directory)) return;
  const physicalRoot = realpathSync.native(root);
  if (
    !directory.isDirectory() ||
    physicalRoot !== join(realpathSync.native(parent), basename(root))
  )
    throw new Error('fixture削除先が不正です');
  await rm(physicalRoot, { recursive: true, force: true });
};

const initializeSeed = async () => {
  seedRoot = await createFixtureRoot();
  seed = await seedFixture(seedRoot);
};

beforeAll(() => {
  seedInitialization = initializeSeed();
  return seedInitialization;
}, STATIC_GATE_TIMEOUT_MS);

afterAll(async () => {
  // Vitestのhook timeoutで初期化は止まらない。書込みと収集が終了するまで削除しない。
  // 初期化の失敗はbeforeAllが報告する。こちらは回収の失敗を報告する。
  await seedInitialization?.catch(() => undefined);
  if (!isNil(seedRoot)) await removeFixture(seedRoot);
}, STATIC_GATE_TIMEOUT_MS);

afterEach(async () => {
  vi.restoreAllMocks();
  const results = await Promise.allSettled(roots.splice(0).map(removeFixture));
  const errors = results.flatMap((result) =>
    result.status === 'rejected' ? [result.reason] : [],
  );
  if (errors.length > 0) throw new AggregateError(errors, 'fixture削除に失敗');
});

describe('M1静的品質ゲートの接続', { timeout: STATIC_GATE_TIMEOUT_MS }, () => {
  it('integrationのclaimを同じ台帳へ接続し、claim削除を拒否する', async () => {
    const { root } = await createFixture();
    const target = 'page:src/app/page.tsx';
    const execution = {
      profile: 'integration',
      project: 'integration',
      runtime: 'vitest-node',
      variant: 'anonymous',
      actorBindings: [{ role: 'operator', actor: 'anonymous' }],
    };
    await json(root, 'e2e/ledger/profiles.json', [
      {
        id: 'integration',
        layer: 'integration',
        executions: [{ project: 'integration', runtime: 'vitest-node' }],
      },
    ]);
    await json(root, 'e2e/ledger/fixtures.json', [
      { id: 'public', actors: ['anonymous'] },
    ]);
    await json(root, 'e2e/ledger/contracts/home.json', [
      {
        target,
        classification: 'read',
        requirements: [
          {
            aspect: 'render',
            layers: ['integration'],
            expectation: '実DBの読取を確認',
            basis: ['src/app/page.tsx'],
            executions: [execution],
          },
        ],
        notApplicable: [],
      },
    ]);
    await json(root, 'e2e/ledger/scenarios/home.json', [
      {
        scenarioId: 'home',
        title: '読取',
        cases: [
          {
            caseId: 'integration-read',
            title: '読取',
            status: 'implemented',
            layer: 'integration',
            fixture: 'public',
            roles: ['operator'],
            checks: [{ target, aspect: 'render', layer: 'integration' }],
            executions: [execution],
            testBindings: ['main'],
            satisfies: [CRITERIA_ID_FIXTURE],
          },
        ],
      },
    ]);
    await json(root, 'scripts/e2e/db-test-files.json', {
      schemaVersion: 1,
      files: [],
      mockedFiles: [],
      verifiedFiles: [
        { path: 'src/main.integration.test.ts', reason: '登録照合' },
      ],
    });
    await write(
      root,
      'src/main.integration.test.ts',
      "import {test} from 'vitest'; test('read', {meta:{ledger:{caseId:'integration-read',variant:'anonymous',binding:'main'}}}, ()=>{throw Error('must not execute')});",
    );
    await write(root, REQUIREMENTS_FILE_FIXTURE, behaviorRequirementsFixture());
    await write(
      root,
      'src/sample.test.ts',
      `import { it } from 'vitest'; it('項目を追加する', { meta: { criteria: ['${CRITERIA_ID_FIXTURE}'] } }, () => {});`,
    );
    const state = await collectStaticState(root);
    expect(state.registrations).toBe(1);
    expect(state.baseline.items).toEqual([]);
    expect(state.legacy.registered).toEqual([]);
    expect(state.criteriaState).toMatchObject({
      requirements: {
        entries: [{ id: CRITERIA_ID_FIXTURE, status: 'active' }],
      },
      caseLinks: [
        {
          id: CRITERIA_ID_FIXTURE,
          caseId: 'integration-read',
          file: 'e2e/ledger/scenarios/home.json',
          layer: 'integration',
        },
      ],
      testLinks: {
        links: [
          {
            id: CRITERIA_ID_FIXTURE,
            file: 'src/sample.test.ts',
            layer: 'unit',
          },
        ],
        problems: [],
      },
    });
    await write(
      root,
      'src/main.integration.test.ts',
      "import {test} from 'vitest'; test('read',()=>{});",
    );
    await expect(collectStaticState(root)).rejects.toThrow();
  });

  it('isolatedのimplemented登録を検査しタグ欠落で未実装扱いへ戻せない', async () => {
    const { root } = await createFixture();
    const target = 'page:src/app/page.tsx';
    const execution = {
      profile: 'isolated',
      project: 'chromium',
      runtime: 'next-production',
      variant: 'anonymous',
      actorBindings: [{ role: 'operator', actor: 'anonymous' }],
    };
    await json(root, 'e2e/ledger/profiles.json', [
      {
        id: 'isolated',
        layer: 'browser',
        executions: [{ project: 'chromium', runtime: 'next-production' }],
      },
    ]);
    await json(root, 'e2e/ledger/fixtures.json', [
      {
        id: 'public',
        actors: ['anonymous'],
      },
    ]);
    await json(root, 'e2e/ledger/contracts/home.json', [
      {
        target,
        classification: 'read',
        requirements: [
          {
            aspect: 'render',
            layers: ['browser'],
            expectation: '公開ページを表示する',
            basis: ['src/app/page.tsx'],
            executions: [execution],
          },
        ],
        notApplicable: [],
      },
    ]);
    await json(root, 'e2e/ledger/scenarios/home.json', [
      {
        scenarioId: 'home',
        title: '公開ページ',
        cases: [
          {
            caseId: 'isolated-render',
            title: '公開表示',
            status: 'implemented',
            layer: 'browser',
            fixture: 'public',
            roles: ['operator'],
            checks: [{ target, aspect: 'render', layer: 'browser' }],
            executions: [execution],
            testBindings: ['main'],
          },
        ],
      },
    ]);
    await write(
      root,
      'isolated-specs/main.spec.ts',
      "import { test } from '@playwright/test'; test('isolated', { tag: ['@case:isolated-render', '@variant:anonymous', '@binding:main'] }, () => { throw new Error('must not execute'); });",
    );
    const state = await collectStaticState(root);
    expect(state.registrations).toBe(1);
    expect(state.baseline.items).toHaveLength(0);
    expect(state.legacy.registered).toEqual([
      expect.objectContaining({
        profile: 'isolated',
        caseId: 'isolated-render',
      }),
    ]);
    await write(
      root,
      'isolated-specs/main.spec.ts',
      "import { test } from '@playwright/test'; test('isolated', () => {});",
    );
    await expect(collectStaticState(root)).rejects.toThrow(
      '静的台帳の整合エラー',
    );
  });

  it('実登録からbootstrapした台帳をreadonlyで検査し二度目のbootstrapは拒否する', async () => {
    const { root, base, state, check } = await createFixture();
    const before = Object.values(ARTIFACTS).map((file) =>
      readArtifact(root, file),
    );
    expect(state.legacy.tests).toHaveLength(4);
    expect(
      state.legacy.tests.some((entry) => entry.profile === 'isolated'),
    ).toBe(true);
    expect(state.baseline.items).toHaveLength(1);
    const result = await check();
    expect(result.issues).toEqual([]);
    expect(result.criteriaCoverage).toEqual(emptyCriteriaCoverage());
    expect(state.criteriaState).toEqual(emptyCriteriaState());
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    expect(
      await runLedgerCheck(['--base', base], root, {
        ...process.env,
        CI: '',
      }),
    ).toBe(true);
    const report = JSON.parse(
      readArtifact(root, 'test-results/quality/static-gate.json') ?? '{}',
    );
    expect(report).toMatchObject({
      base,
      head: base,
      baselineDigest: baselineDigest(state.baseline),
      registrations: state.registrations,
      criteriaCoverage: emptyCriteriaCoverage(),
      commonCoverage: emptyCommonCoverage(),
    });
    expect(
      Object.values(ARTIFACTS).map((file) => readArtifact(root, file)),
    ).toEqual(before);
    await expect(
      runLedgerCheck(['--base', 'f'.repeat(40)], root, {
        ...process.env,
        CI: '',
      }),
    ).rejects.toThrow();
    const failedReport = JSON.parse(
      readArtifact(root, 'test-results/quality/static-gate.json') ?? '{}',
    );
    expect(failedReport).toMatchObject({
      stage: 'M1-static',
      status: 'failed',
    });
    expect(failedReport).not.toHaveProperty('issues');
  });

  it('PR内再baselineだけでは新Action不足を通せない', async () => {
    const { root, base, check } = await createFixture();
    await write(
      root,
      'src/app/actions.ts',
      `'use server'; export async function save() { return true; }`,
    );
    const state = await collectStaticState(root);
    // 台帳を更新しなくても、抽出結果から新しい不足を見つける。
    expect((await check(state)).issues).toContainEqual(
      expect.objectContaining({
        code: 'NEW_PENDING_ITEM',
        subject: expect.stringContaining('save'),
      }),
    );
    await expect(refreshLedger(root, 'update')).rejects.toThrow('不足を増やす');
    const diagnostic = {
      category: 'source-diagnostic',
      code: 'UNRESOLVED_CALL',
      anchor: {
        ownerId: 'module:src/app/actions.ts',
        syntaxHash: 'a'.repeat(64),
        occurrence: 0,
      },
    } satisfies StaticState['baseline']['items'][number];
    state.baseline.items.push(diagnostic);
    save(root, state);
    const key = pendingKey(diagnostic);
    const result = await checkStaticState({
      root,
      state,
      revisions: { base, head: base },
      ledgerRebaselineApproval: JSON.stringify([
        { digest: pendingAdditionsDigest({ core: [key], surface: [] }) },
      ]),
    });
    expect(result.issues).not.toContainEqual(
      expect.objectContaining({ code: 'NEW_PENDING_ITEM', subject: key }),
    );
    expect(result.issues).toContainEqual(
      expect.objectContaining({
        code: 'NEW_PENDING_ITEM',
        subject: expect.stringContaining('save'),
      }),
    );
  });

  it('旧testを消して目録を再生成してもbaseの登録から削除を検出する', async () => {
    const { root, check } = await createFixture();
    await write(
      root,
      'specs/main.spec.ts',
      `import { test } from '@playwright/test';\ntest('first', () => { throw new Error('must not execute'); });`,
    );
    const state = await collectStaticState(root);
    save(root, state);
    expect(
      (await check(state)).issues.some(
        (issue) => issue.code === 'REMOVED_LEGACY',
      ),
    ).toBe(true);
  });

  it('行の移動だけなら台帳を更新しなくても通り、base不在は失敗する', async () => {
    const { root, state, check } = await createFixture();
    await write(
      root,
      'src/app/page.tsx',
      '// 行移動\nexport default function Page() { return null; }',
    );
    const current = await collectStaticState(root);
    expect(current.inventory).not.toEqual(state.inventory);
    expect((await check(current)).issues).toEqual([]);
    await expect(check(state, 'f'.repeat(40))).rejects.toThrow();
  });

  it('旧testの本文だけを変えて目録を更新しなければ陳腐化として失敗する', async () => {
    const { root, check } = await createFixture();
    await write(
      root,
      'specs/main.spec.ts',
      `import { test } from '@playwright/test';\ntest('first', () => { throw new Error('changed body'); });\ntest('second', () => {});`,
    );
    const { issues } = await check(await collectStaticState(root));
    expect(issues).toContainEqual(
      expect.objectContaining({
        code: 'STALE_ARTIFACT',
        subject: ARTIFACTS.legacy,
      }),
    );
  });

  it('初回schema未導入でも承認なし・別head・別digestは通さない', async () => {
    const { root, before, base, state, check } = await createFixture();
    await expect(check(state, before)).rejects.toThrow('外部承認');
    const approval = {
      base: before,
      head: base,
      digest: baselineDigest(state.baseline),
    };
    expect(
      (await check(state, before, JSON.stringify(approval))).isBootstrap,
    ).toBe(true);
    const eventPath = join(root, 'test-results/event.json');
    await json(root, 'test-results/event.json', {
      number: 1,
      pull_request: {
        base: {
          sha: before,
          ref: 'develop',
          repo: { full_name: 'owner/repository' },
        },
        head: { sha: base },
      },
    });
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    expect(
      await runLedgerCheck([], root, {
        ...process.env,
        CI: 'true',
        GITHUB_EVENT_NAME: 'pull_request',
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_SHA: base,
        GITHUB_REF: 'refs/pull/1/merge',
        GITHUB_REPOSITORY: 'owner/repository',
        E2E_LEDGER_BOOTSTRAP_APPROVAL: JSON.stringify(approval),
      }),
    ).toBe(true);
    await expect(
      check(state, before, JSON.stringify({ ...approval, head: before })),
    ).rejects.toThrow('一致');
    await expect(
      check(
        state,
        before,
        JSON.stringify({ ...approval, digest: '0'.repeat(64) }),
      ),
    ).rejects.toThrow('一致');
  });

  it('移行理由の別baseへの追加や既存履歴の削除を拒否する', async () => {
    const { root, before, check } = await createFixture();
    await json(root, ARTIFACTS.migrations, {
      schemaVersion: 1,
      entries: [{ base: before, policy: [], legacy: [] }],
    });
    expect((await check()).issues.map((issue) => issue.code)).toContain(
      'UNRELATED_MIGRATION',
    );
    const revision = commit(root);
    await json(root, ARTIFACTS.migrations, { schemaVersion: 1, entries: [] });
    expect(
      (await check(undefined, revision)).issues.map((issue) => issue.code),
    ).toContain('REMOVED_MIGRATION_HISTORY');
  });

  it('appの実行先の削除を、比較元と同じ指紋の記録があるときだけ認める', async () => {
    const { root, state, check } = await createFixture();
    const executionOf = ({ legacy }: StaticState) => ({
      schemaVersion: 1,
      entries: [
        ...legacy.tests.map(({ key, fingerprint }) => ({
          key,
          fingerprint,
          disposition: 'local',
        })),
        ...legacy.registered.map(
          ({ key, fingerprint, caseId, variant, binding }) => ({
            key,
            fingerprint,
            disposition: 'registered',
            registration: { caseId, variant, binding },
          }),
        ),
      ],
    });
    // 比較元にだけ、削除した機能の case に登録した旧appのtestがあった状態を作る
    const source = state.legacy.tests.find(({ profile }) => profile === 'app');
    expect(source).toBeDefined();
    if (isNil(source)) return;
    const titlePath = [...source.titlePath.slice(0, -1), 'third'];
    const retired = {
      ...source,
      titlePath,
      key: legacyKey(source.profile, { ...source, titlePath }),
      fingerprint: 'a'.repeat(64),
      caseId: 'retired-case',
      variant: 'default',
      binding: 'main',
    };
    const before = structuredClone(state);
    before.legacy.registered.push(retired);
    save(root, before);
    await json(root, 'e2e/ledger/legacy-execution.json', executionOf(before));
    const revision = commit(root);

    save(root, state);
    await json(root, 'e2e/ledger/legacy-execution.json', executionOf(state));
    const after = state;
    const codes = async () =>
      (await check(after, revision)).issues.map(({ code, subject }) => ({
        code,
        subject,
      }));
    expect(await codes()).toContainEqual({
      code: 'REMOVED_EXECUTION_ENTRY',
      subject: retired.key,
    });

    const record = (fingerprint: string) =>
      json(root, ARTIFACTS.migrations, {
        schemaVersion: 1,
        entries: [
          {
            base: revision,
            policy: [],
            legacy: [],
            appRetire: [
              { key: retired.key, fingerprint, reason: '機能の削除' },
            ],
          },
        ],
      });
    await record('0'.repeat(64));
    expect(await codes()).toEqual(
      expect.arrayContaining([
        { code: 'UNUSED_APP_RETIRE_MIGRATION', subject: retired.key },
        { code: 'REMOVED_EXECUTION_ENTRY', subject: retired.key },
      ]),
    );

    await record(retired.fingerprint);
    const issues = await codes();
    expect(issues).not.toContainEqual({
      code: 'REMOVED_EXECUTION_ENTRY',
      subject: retired.key,
    });
    expect(issues).not.toContainEqual({
      code: 'UNUSED_APP_RETIRE_MIGRATION',
      subject: retired.key,
    });
  });

  it('local の旧testの削除を、比較元と同じ指紋の退役の記録があるときだけ認める', async () => {
    const { root, state, check } = await createFixture();
    const executionOf = ({ legacy }: StaticState) => ({
      schemaVersion: 1,
      entries: legacy.tests.map(({ key, fingerprint }) => ({
        key,
        fingerprint,
        disposition: 'local',
      })),
    });
    const retired = state.legacy.tests.find(
      ({ titlePath }) => titlePath.at(-1) === 'second',
    );
    expect(retired).toBeDefined();
    if (isNil(retired)) return;
    await json(root, 'e2e/ledger/legacy-execution.json', executionOf(state));
    const revision = commit(root);

    // 同じことを別のテストが確かめる想定で、旧testを1件消す
    await write(
      root,
      'specs/main.spec.ts',
      `import { test } from '@playwright/test';\ntest('first', () => { throw new Error('must not execute'); });`,
    );
    const after = await collectStaticState(root);
    save(root, after);
    await json(root, 'e2e/ledger/legacy-execution.json', executionOf(after));
    const codes = async () =>
      (await check(after, revision)).issues.map(({ code, subject }) => ({
        code,
        subject,
      }));
    expect(await codes()).toEqual(
      expect.arrayContaining([
        { code: 'REMOVED_LEGACY', subject: retired.key },
        { code: 'REMOVED_EXECUTION_ENTRY', subject: retired.key },
      ]),
    );

    await json(root, ARTIFACTS.migrations, {
      schemaVersion: 1,
      entries: [
        {
          base: revision,
          policy: [],
          legacy: [],
          appRetire: [
            {
              key: retired.key,
              fingerprint: retired.fingerprint,
              reason: '別のテストで確かめる',
            },
          ],
        },
      ],
    });
    const issues = await codes();
    for (const code of [
      'REMOVED_LEGACY',
      'REMOVED_EXECUTION_ENTRY',
      'UNUSED_APP_RETIRE_MIGRATION',
    ])
      expect(issues).not.toContainEqual({ code, subject: retired.key });
  });

  it('初期成果物とGit履歴を複製し、ケース間で変更を共有しない', async () => {
    const first = await createFixture();
    const second = await createFixture();
    expect(
      git(second.root, 'rev-parse', 'HEAD', 'HEAD^').split(/\r?\n/),
    ).toEqual([seed.base, seed.before]);
    // 目録（ARTIFACTS.inventory）は過去のコミットにだけあり、保存しない。
    for (const file of Object.values(ARTIFACTS).filter(
      (path) => path !== ARTIFACTS.inventory,
    )) {
      expect(await readFile(join(second.root, file))).toEqual(
        await readFile(join(seed.root, file)),
      );
    }

    const file = 'src/app/page.tsx';
    await write(first.root, file, '// 片方のコピーだけ変更');
    expect(commit(first.root)).not.toBe(second.base);
    first.state.legacy.tests.length = 0;
    expect(git(second.root, 'rev-parse', 'HEAD')).toBe(second.base);
    expect(await readFile(join(second.root, file))).toEqual(
      await readFile(join(seed.root, file)),
    );
    expect(second.state.legacy.tests).toHaveLength(4);
    expect(seed.state.legacy.tests).toHaveLength(4);
  });
});
