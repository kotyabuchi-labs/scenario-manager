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
import { ARTIFACTS, checkStaticState, collectStaticState } from './staticGate';
import { toTestRegistrations } from './testRegistrations';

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

// app の test は case の tag で結ぶ（tag が無いと UNTAGGED_TEST）。
const APP_SPEC = [
  "import { test } from '@playwright/test';",
  "test('first', { tag: ['@case:app-main', '@variant:first', '@binding:main'] }, () => { throw new Error('must not execute'); });",
  "test('second', { tag: ['@case:app-main', '@variant:second', '@binding:main'] }, () => {});",
].join('\n');
// app の case を使わない検査は、tag を外して app の台帳から独立させる。
const UNTAGGED_APP_SPEC = `import { test } from '@playwright/test';\ntest('first', () => { throw new Error('must not execute'); });\ntest('second', () => {});`;

// 台帳を差し替える検査では、storybook・isolated の test から tag を外して台帳から独立させる。
const untagSideSpecs = async (root: string) => {
  await write(
    root,
    '.storybook/tests/main.spec.ts',
    "import { test } from '@playwright/test';\ntest('story', () => {});",
  );
  await write(
    root,
    'isolated-specs/main.spec.ts',
    "import { test } from '@playwright/test'; test('isolated', () => {});",
  );
};

const APP_EXECUTIONS = ['first', 'second'].map((variant) => ({
  profile: 'app',
  project: '',
  runtime: 'next-production',
  variant,
  actorBindings: [{ role: 'visitor', actor: 'anonymous' }],
}));

// storybook・isolated の test も tag で結ぶ（tag が無いと UNTAGGED_TEST）。
const STORY_EXECUTION = {
  profile: 'storybook',
  project: '',
  runtime: 'storybook',
  variant: 'story',
  actorBindings: [{ role: 'visitor', actor: 'anonymous' }],
};
const ISOLATED_EXECUTION = {
  profile: 'isolated',
  project: 'chromium',
  runtime: 'next-production',
  variant: 'isolated',
  actorBindings: [{ role: 'visitor', actor: 'anonymous' }],
};
const sideCase = (
  caseId: string,
  layer: 'browser' | 'storybook',
  execution: typeof STORY_EXECUTION,
) => ({
  caseId,
  title: `${caseId} を表示する`,
  status: 'implemented',
  layer,
  fixture: 'app-seed',
  roles: ['visitor'],
  checks: [{ target: 'page:src/app/page.tsx', aspect: 'render', layer }],
  executions: [execution],
  testBindings: ['main'],
});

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
    'playwright.shared-seed.config.ts',
    `export default { testDir: './specs' };`,
  );
  await write(root, 'specs/main.spec.ts', APP_SPEC);
  await write(
    root,
    '.storybook/playwright.config.ts',
    `export default { testDir: './tests' };`,
  );
  await write(
    root,
    '.storybook/tests/main.spec.ts',
    "import { test } from '@playwright/test';\ntest('story', { tag: ['@case:story-main', '@variant:story', '@binding:main'] }, () => {});",
  );
  await write(
    root,
    'playwright.isolated.config.ts',
    `export default { testDir: './isolated-specs', projects: [{ name: 'chromium' }] };`,
  );
  await write(
    root,
    'isolated-specs/main.spec.ts',
    "import { test } from '@playwright/test'; test('isolated', { tag: ['@case:isolated-main', '@variant:isolated', '@binding:main'] }, () => { throw new Error('must not execute'); });",
  );
  for (const file of ['execution-groups', 'exceptions'])
    await json(root, `e2e/ledger/${file}.json`, []);
  await json(root, 'e2e/ledger/profiles.json', [
    {
      id: 'app',
      layer: 'browser',
      executions: [{ project: '', runtime: 'next-production' }],
    },
    {
      id: 'storybook',
      layer: 'storybook',
      executions: [{ project: '', runtime: 'storybook' }],
    },
    {
      id: 'isolated',
      layer: 'browser',
      executions: [{ project: 'chromium', runtime: 'next-production' }],
    },
  ]);
  await json(root, 'e2e/ledger/fixtures.json', [
    { id: 'app-seed', actors: ['anonymous'] },
  ]);
  await json(root, 'e2e/ledger/contracts/home.json', [
    {
      target: 'page:src/app/page.tsx',
      classification: 'read',
      requirements: [
        {
          aspect: 'render',
          layers: ['browser', 'storybook'],
          expectation: 'トップを開くと表示する。',
          basis: ['specs/main.spec.ts'],
          executions: [...APP_EXECUTIONS, STORY_EXECUTION, ISOLATED_EXECUTION],
        },
      ],
      notApplicable: [],
    },
  ]);
  await json(root, 'e2e/ledger/scenarios/home.json', [
    {
      scenarioId: 'app-main',
      title: 'トップ',
      cases: [
        {
          caseId: 'app-main',
          title: 'トップを表示する',
          status: 'implemented',
          layer: 'browser',
          fixture: 'app-seed',
          roles: ['visitor'],
          checks: [
            {
              target: 'page:src/app/page.tsx',
              aspect: 'render',
              layer: 'browser',
            },
          ],
          executions: APP_EXECUTIONS,
          testBindings: ['main'],
        },
        sideCase('story-main', 'storybook', STORY_EXECUTION),
        sideCase('isolated-main', 'browser', ISOLATED_EXECUTION),
      ],
    },
  ]);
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
  const check = (current: StaticState = state, revision = base) =>
    checkStaticState({
      root,
      state: current,
      revisions: { base: revision, head: base },
    });
  return { root, before, base, state, check };
};
const save = (root: string, state: StaticState) => {
  writeArtifact(
    root,
    ARTIFACTS.registrations,
    `${JSON.stringify(toTestRegistrations(state.discovered), null, 2)}\n`,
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
    await write(root, 'specs/main.spec.ts', UNTAGGED_APP_SPEC);
    await untagSideSpecs(root);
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
    expect(state.discovered.registered).toEqual([]);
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
    await write(root, 'specs/main.spec.ts', UNTAGGED_APP_SPEC);
    await untagSideSpecs(root);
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
    expect(state.discovered.registered).toEqual([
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

  it('実登録から作った台帳を、保存物を書き換えずに検査する', async () => {
    const { root, base, state, check } = await createFixture();
    const before = Object.values(ARTIFACTS).map((file) =>
      readArtifact(root, file),
    );
    expect(state.discovered.tests).toHaveLength(0);
    expect(
      state.discovered.registered.map(({ profile }) => profile).sort(),
    ).toEqual(['app', 'app', 'isolated', 'storybook']);
    // 唯一のページは app の case が契約を満たすので、不足は無い。
    expect(state.baseline.items).toEqual([]);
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

  it('画面を移す変更で、契約の無い保存の処理が台帳から消えたら止める', async () => {
    const { root, check } = await createFixture();
    await write(
      root,
      'src/app/terms/page.tsx',
      'export default function Terms() { return null; }',
    );
    await write(
      root,
      'src/app/actions.ts',
      `'use server'; export async function save() { return true; }`,
    );
    save(root, await collectStaticState(root));
    const base = commit(root);
    const move = async (actions: string) => {
      await rm(join(root, 'src/app/terms/page.tsx'), { force: true });
      await write(
        root,
        'src/app/terms/page.spa.tsx',
        'export default function Terms() { return null; }',
      );
      await write(root, 'src/app/actions.ts', actions);
      const { issues } = await check(await collectStaticState(root), base);
      return issues.filter(({ code }) => code === 'MOVED_SCREEN_LOST_TARGET');
    };
    expect(
      await move(`'use server'; export async function save() { return true; }`),
    ).toEqual([]);
    expect(await move('export async function save() { return true; }')).toEqual(
      [expect.objectContaining({ subject: 'action:src/app/actions.ts#save' })],
    );
  });

  it('profile を問わず、tag の無い test を止める', async () => {
    const { root, check } = await createFixture();
    await write(
      root,
      'specs/main.spec.ts',
      `${APP_SPEC}\ntest('third', () => {});`,
    );
    await write(
      root,
      '.storybook/tests/main.spec.ts',
      "import { test } from '@playwright/test';\ntest('story', { tag: ['@case:story-main', '@variant:story', '@binding:main'] }, () => {});\ntest('untagged story', () => {});",
    );
    const current = await collectStaticState(root);
    save(root, current);
    const untagged = current.discovered.tests;
    expect(
      untagged.map(({ profile, titlePath }) => [profile, titlePath]),
    ).toEqual([
      ['app', ['third']],
      ['storybook', ['untagged story']],
    ]);
    expect(
      (await check(current)).issues.map(({ code, subject }) => ({
        code,
        subject,
      })),
    ).toEqual(
      untagged.map(({ key }) => ({ code: 'UNTAGGED_TEST', subject: key })),
    );
  });

  it.each([
    'skip',
    'fixme',
  ] as const)('app の test に %s を付けると止める', async (type) => {
    const { root, check } = await createFixture();
    await write(
      root,
      'specs/main.spec.ts',
      APP_SPEC.replace("test('second'", `test.${type}('second'`),
    );
    const current = await collectStaticState(root);
    save(root, current);
    const skipped = current.discovered.registered.find(
      ({ titlePath }) => titlePath.at(-1) === 'second',
    );
    expect(
      (await check(current)).issues.map(({ code, subject }) => ({
        code,
        subject,
      })),
    ).toContainEqual({ code: 'SKIPPED_APP_TEST', subject: skipped?.key });
  });

  it('app の test を別の variant に結び直すと、契約の差分として移行記録を求める', async () => {
    const { root, check } = await createFixture();
    const executions = ['first', 'third'].map((variant) => ({
      ...APP_EXECUTIONS[0],
      variant,
    }));
    await write(
      root,
      'specs/main.spec.ts',
      APP_SPEC.replace('@variant:second', '@variant:third'),
    );
    const ledger = (file: string) =>
      JSON.parse(readArtifact(root, file) ?? '[]');
    const contracts = ledger('e2e/ledger/contracts/home.json');
    contracts[0].requirements[0].executions = [
      ...executions,
      STORY_EXECUTION,
      ISOLATED_EXECUTION,
    ];
    await json(root, 'e2e/ledger/contracts/home.json', contracts);
    const scenarios = ledger('e2e/ledger/scenarios/home.json');
    scenarios[0].cases[0].executions = executions;
    await json(root, 'e2e/ledger/scenarios/home.json', scenarios);
    const current = await collectStaticState(root);
    save(root, current);
    expect((await check(current)).issues.map(({ code }) => code)).toContain(
      'MISSING_POLICY_MIGRATION',
    );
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

  it('tag 付き test の本文だけを変えて目録を更新しなければ陳腐化として失敗する', async () => {
    const { root, check } = await createFixture();
    await write(
      root,
      'specs/main.spec.ts',
      APP_SPEC.replace('must not execute', 'changed body'),
    );
    const { issues } = await check(await collectStaticState(root));
    expect(issues).toContainEqual(
      expect.objectContaining({
        code: 'STALE_ARTIFACT',
        subject: ARTIFACTS.registrations,
      }),
    );
  });

  it('比較元に台帳の保存物が無ければ止める', async () => {
    const { before, state, check } = await createFixture();
    await expect(check(state, before)).rejects.toThrow(
      `台帳の保存物がありません: ${ARTIFACTS.baseline}, ${ARTIFACTS.registrations}`,
    );
  });

  it('比較元に登録目録だけが無くても止める', async () => {
    const { root, state, check } = await createFixture();
    await rm(join(root, ARTIFACTS.registrations));
    const revision = commit(root);
    await expect(check(state, revision)).rejects.toThrow(
      `台帳の保存物がありません: ${ARTIFACTS.registrations}。`,
    );
  });

  it('移行理由の別baseへの追加や既存履歴の削除を拒否する', async () => {
    const { root, before, check } = await createFixture();
    await json(root, ARTIFACTS.migrations, {
      schemaVersion: 1,
      entries: [{ base: before, policy: [] }],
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

  it('初期成果物とGit履歴を複製し、ケース間で変更を共有しない', async () => {
    const first = await createFixture();
    const second = await createFixture();
    expect(
      git(second.root, 'rev-parse', 'HEAD', 'HEAD^').split(/\r?\n/),
    ).toEqual([seed.base, seed.before]);
    for (const file of Object.values(ARTIFACTS)) {
      expect(await readFile(join(second.root, file))).toEqual(
        await readFile(join(seed.root, file)),
      );
    }

    const file = 'src/app/page.tsx';
    await write(first.root, file, '// 片方のコピーだけ変更');
    expect(commit(first.root)).not.toBe(second.base);
    first.state.discovered.registered.length = 0;
    expect(git(second.root, 'rev-parse', 'HEAD')).toBe(second.base);
    expect(await readFile(join(second.root, file))).toEqual(
      await readFile(join(seed.root, file)),
    );
    expect(second.state.discovered.registered).toHaveLength(4);
    expect(seed.state.discovered.registered).toHaveLength(4);
  });
});
