import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sharedSeedProjectSchema } from '../../e2e/fixtures/sharedSeedSchema';
import { discover } from './discover';
import { runLocalCommand } from './environmentCommands';
import {
  createTestRegistrationsFixture,
  discoveredRegistrationsFixture,
} from './fixtures/discoveredRegistrations';
import { appFixture } from './fixtures/isolatedApp';
import { verificationFixture } from './fixtures/verification';
import { writeArtifact } from './ledgerArtifacts';
import {
  describeSharedSeedResult,
  parseSharedSeedArguments,
  runSharedSeed,
  SHARED_SEED_FAILURE_LOG,
} from './runSharedSeed';
import { runSharedSeedProject } from './sharedSeedProjectRun';
import { aggregateSharedSeedResults } from './sharedSeedResults';
import {
  createSharedSeedSelection,
  validateSharedSeedDiscovery,
} from './sharedSeedSelection';
import {
  assertSharedSeedSources,
  captureSharedSeedSources,
} from './sharedSeedSourceGuard';
import { discoverTestRegistrations } from './testRegistrationDiscovery';
import { createVerificationAppBuild } from './verificationAppBuild';

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { SharedSeedResult } from './sharedSeedResults';

vi.mock('./discover', () => ({ discover: vi.fn() }));
vi.mock('./environmentCommands', () => ({ runLocalCommand: vi.fn() }));
vi.mock('./sharedSeedSourceGuard', () => ({
  captureSharedSeedSources: vi.fn(),
  assertSharedSeedSources: vi.fn(),
}));
vi.mock('./testRegistrationDiscovery', async (original) => ({
  ...(await original<typeof import('./testRegistrationDiscovery')>()),
  discoverTestRegistrations: vi.fn(),
}));
vi.mock('./sharedSeedProjectRun', () => ({ runSharedSeedProject: vi.fn() }));
vi.mock('./sharedSeedResults', async (original) => {
  const actual = await original<typeof import('./sharedSeedResults')>();
  return {
    ...actual,
    aggregateSharedSeedResults: vi.fn(actual.aggregateSharedSeedResults),
  };
});
vi.mock('./sharedSeedSelection', async (original) => {
  const actual = await original<typeof import('./sharedSeedSelection')>();
  return {
    ...actual,
    createSharedSeedSelection: vi.fn(actual.createSharedSeedSelection),
    validateSharedSeedDiscovery: vi.fn(actual.validateSharedSeedDiscovery),
  };
});
vi.mock('./ledgerArtifacts', async (original) => {
  const actual = await original<typeof import('./ledgerArtifacts')>();
  return { ...actual, writeArtifact: vi.fn(actual.writeArtifact) };
});
const registrations = createTestRegistrationsFixture();
const roots: string[] = [];
const gate = () => {
  let release = () => {};
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};
const setup = async () => {
  const value = appFixture();
  roots.push(value.root);
  const directory = join(value.root, 'e2e', 'ledger');
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, 'test-registrations.generated.json'),
    JSON.stringify(registrations),
  );
  const discovered = discoveredRegistrationsFixture(registrations);
  const discovery = {
    schemaVersion: 1 as const,
    profile: 'app',
    projects: [],
    tests: [],
    errors: [],
  };
  const events: string[] = [];
  const control = {
    failedProject: '',
    failurePhases: [] as string[],
    waitingProject: '',
    discoveryFailure: false,
    buildFailure: false,
    saveFailure: '',
    sourceChanged: false,
    shouldBuildApp: false,
    shouldFailBuildDisposal: false,
  };
  vi.mocked(captureSharedSeedSources).mockReturnValue({
    root: value.root,
    files: [{ file: 'e2e/synthetic.spec.ts', sha256: 'a'.repeat(64) }],
  });
  vi.mocked(assertSharedSeedSources).mockImplementation(() => {
    if (control.sourceChanged) throw new Error('source changed');
  });
  const started = gate();
  const pending = gate();
  const signals: AbortSignal[] = [];
  const disposeBuild = vi.fn();
  // 保存呼出とpayloadを観測する。writer自身のatomic renameは専用テストの責務。
  const written = new Map<string, string>();
  vi.mocked(writeArtifact).mockImplementation((_root, file, content) => {
    if (
      (control.saveFailure === 'initial' &&
        file.endsWith('shared-seed-run.json')) ||
      (control.saveFailure === 'discovery' &&
        file.endsWith('shared-seed-run-discovery.json')) ||
      (control.saveFailure === 'final' &&
        file.endsWith('shared-seed-run.json') &&
        content.includes('\n  "status": "passed",'))
    )
      throw new Error('private-write-error');
    written.set(file, content);
  });
  vi.mocked(discover).mockImplementation(async () => {
    events.push('discover');
    if (control.discoveryFailure) throw new Error('private-discovery-error');
    return discovery;
  });
  vi.mocked(discoverTestRegistrations).mockImplementation(
    async (_root, reports) => {
      events.push('build');
      expect(reports).toEqual([discovery]);
      if (control.buildFailure) throw new Error('private-build-error');
      return discovered;
    },
  );
  vi.mocked(runSharedSeedProject, { partial: true }).mockImplementation(
    async (root, input, appBuild, signal, progress) => {
      if (control.shouldBuildApp) {
        if (signals.length === 0) {
          const dispose = appBuild.dispose;
          vi.spyOn(appBuild, 'dispose').mockImplementation(async () => {
            disposeBuild();
            if (control.shouldFailBuildDisposal)
              throw new Error('private-build-dispose-error');
            await dispose();
          });
        }
        const connection = structuredClone(value.connection);
        connection.manifest.worktreeRoot = root;
        connection.manifest.workdir = join(
          root,
          'test-results',
          'environments',
          `run-${connection.manifest.runId}`,
        );
        connection.lease.worktreeRoot = root;
        await appBuild.build(connection, {
          signal,
          log: join(value.workdir, 'build.private.log'),
        });
      }
      events.push(`start:${input.project}`);
      signals.push(signal);
      progress?.({
        project: input.project,
        phase: 'fixture-cleanup',
        runId: `run-${signals.length}`,
      });
      if (input.project === control.waitingProject) {
        started.release();
        await pending.promise;
      }
      const results: SharedSeedResult[] = [
        ...discovered.tests,
        ...discovered.registered,
      ]
        .filter((entry) => entry.project === input.project)
        .map((entry) => ({
          key: entry.key,
          fingerprint: entry.fingerprint,
          status: 'passed',
          expectedStatus: 'passed',
          annotations: entry.annotations,
        }));
      events.push(`closed:${input.project}`);
      return {
        project: input.project,
        status: input.project === control.failedProject ? 'failed' : 'passed',
        phase: 'fixture-cleanup',
        failurePhases: control.failurePhases,
        results,
        runId: `run-${signals.length}`,
      };
    },
  );
  const receipt = (): unknown => {
    const content = written.get('test-results/quality/shared-seed-run.json');
    if (!content) throw new Error('receiptがありません。');
    return JSON.parse(content);
  };
  return {
    ...value,
    events,
    control,
    started,
    pending,
    discovered,
    signals,
    disposeBuild,
    receipt,
    hasReceipt: () => written.has('test-results/quality/shared-seed-run.json'),
    written: (file: string) => written.get(file),
  };
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(runLocalCommand).mockResolvedValue('');
  vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  vi.spyOn(process, 'once');
  for (const key of [
    'SCENARIO_E2E_BUILD_ID',
    'SCENARIO_E2E_RUN_ID',
    'SCENARIO_E2E_CREDENTIALS',
    'SCENARIO_E2E_SHARED_SEED_CONTEXT',
    'SCENARIO_E2E_SHARED_SEED_PROJECT',
  ])
    vi.stubEnv(key, undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) {
    if (!root.startsWith(join(realpathSync(tmpdir()), 'e2e-isolated-app-')))
      throw new Error('テスト所有外は削除しません。');
    rmSync(root, { recursive: true, force: true });
  }
});

describe('共有 seed の実行の結果の案内', () => {
  it('projectごとの結果と、原因のログがある場所だけを示す', () => {
    const root = realpathSync(
      mkdtempSync(join(realpathSync(tmpdir()), 'e2e-isolated-app-')),
    );
    roots.push(root);
    const log = join(
      root,
      'test-results/environments/run-b/shared-seed-failure.log',
    );
    mkdirSync(join(log, '..'), { recursive: true });
    writeFileSync(log, 'x');
    const text = describeSharedSeedResult(root, {
      status: 'failed',
      projects: [
        { project: 'chromium', status: 'passed', runId: 'a' },
        { project: 'mobile-chrome', status: 'failed', runId: 'b' },
      ],
    });
    expect(text).toContain('共有 seed E2E: 失敗');
    expect(text).toContain(
      'chromium: 成功（環境の記録: test-results/environments/run-a/）',
    );
    expect(text).toContain(
      '失敗の原因: test-results/environments/run-b/shared-seed-failure.log',
    );
    expect(text).not.toContain(SHARED_SEED_FAILURE_LOG);
  });
  it('一部だけの実行の成功は、全件の成功と区別して示す', () => {
    const projects = [{ project: 'chromium', status: 'passed', runId: 'a' }];
    const describeStatus = (status: string) =>
      describeSharedSeedResult('missing-root', { status, projects }).split(
        '\n',
      )[0];
    expect(describeStatus('passed')).toBe('共有 seed E2E: 成功');
    expect(describeStatus('partial-passed')).toBe(
      '共有 seed E2E: 成功（一部だけの実行）',
    );
  });
});

describe('共有 seed の実行CLIの引数', () => {
  it('引数なしは4project、--projectは単独診断を指定する', () => {
    expect(parseSharedSeedArguments([])).toEqual({
      projects: sharedSeedProjectSchema.options,
    });
    expect(parseSharedSeedArguments(['--project', 'chromium-auth'])).toEqual({
      projects: ['chromium-auth'],
    });
  });
  it('--specは単独でも--projectとの組み合わせでも指定でき、Windowsの区切りも受け付ける', () => {
    expect(
      parseSharedSeedArguments(['--spec', 'e2e\\auth\\home.spec.ts']),
    ).toEqual({
      projects: sharedSeedProjectSchema.options,
      spec: 'e2e/auth/home.spec.ts',
    });
    expect(
      parseSharedSeedArguments([
        '--spec',
        'e2e/auth/home.spec.ts',
        '--project',
        'chromium-auth',
      ]),
    ).toEqual({ projects: ['chromium-auth'], spec: 'e2e/auth/home.spec.ts' });
  });
  it('PowerShellの補完が付ける先頭の.\\を除いて登録名にそろえる', () => {
    expect(
      parseSharedSeedArguments(['--spec', '.\\e2e\\auth\\home.spec.ts']).spec,
    ).toBe('e2e/auth/home.spec.ts');
  });
  it.each(
    [
      ['--project'],
      ['--project', 'unknown'],
      ['--all'],
      ['--project', 'chromium', '--project', 'mobile-chrome'],
      ['--spec'],
      ['e2e/auth/home.spec.ts'],
    ].map((args) => ({ args })),
  )('不正引数$argsを拒否する', ({ args }) => {
    expect(() => parseSharedSeedArguments(args)).toThrow();
  });
});

describe('共有 seed の実行の集約と中断', () => {
  it('列挙の失敗を保存し、projectを起動しない', async () => {
    const value = await setup();
    value.control.discoveryFailure = true;
    const result = await runSharedSeed(value.root);
    expect(result.status).toBe('failed');
    expect(runSharedSeedProject).not.toHaveBeenCalled();
    expect(aggregateSharedSeedResults).not.toHaveBeenCalled();
    expect(value.receipt()).toMatchObject({
      status: 'failed',
      phase: 'discovery',
    });
    expect(JSON.stringify(value.receipt())).not.toContain(
      'private-discovery-error',
    );
    // 公開receiptに出さない原因は、非公開のログで追える
    expect(value.written(SHARED_SEED_FAILURE_LOG)).toContain(
      'private-discovery-error',
    );
  });
  it('成功した実行は、前回の失敗のログを残さない', async () => {
    const value = await setup();
    mkdirSync(join(value.root, 'test-results', 'quality'), { recursive: true });
    writeFileSync(join(value.root, SHARED_SEED_FAILURE_LOG), 'stale');
    const result = await runSharedSeed(value.root);
    expect(result.status).toBe('passed');
    expect(existsSync(join(value.root, SHARED_SEED_FAILURE_LOG))).toBe(false);
  });
  it('単独起動は4projectで1回のNextビルドを共有し最後に削除する', async () => {
    const value = await setup();
    value.control.shouldBuildApp = true;
    const result = await runSharedSeed(value.root);
    expect(result.status).toBe('passed');
    const builds = vi
      .mocked(runSharedSeedProject)
      .mock.calls.map((call) => call[2]);
    const appBuild = builds[0];
    if (isNil(appBuild)) throw new Error('ビルドの所有者がありません。');
    expect(builds).toHaveLength(sharedSeedProjectSchema.options.length);
    expect(builds.every((build) => build === appBuild)).toBe(true);
    expect(
      vi.mocked(runLocalCommand).mock.calls.map(([, args]) => args),
    ).toEqual([
      [
        expect.stringMatching(/[\\/]vite\.js$/),
        'build',
        '--config',
        'src/spa/vite.config.ts',
      ],
      [expect.stringMatching(/[\\/]next$/), 'build'],
    ]);
    expect(value.disposeBuild).toHaveBeenCalledOnce();
    expect(existsSync(appBuild.distDirectory)).toBe(false);
    expect(existsSync(dirname(appBuild.tsconfigPath))).toBe(false);
  });

  it.each([
    false,
    true,
  ])('単独起動の削除失敗を非公開ログに残す（project失敗: %s）', async (projectFailed) => {
    const value = await setup();
    value.control.shouldBuildApp = true;
    value.control.shouldFailBuildDisposal = true;
    if (projectFailed) {
      value.control.failedProject = 'mobile-chrome';
      value.control.failurePhases = ['browser'];
    }
    const result = await runSharedSeed(value.root);
    const failurePhase = projectFailed ? 'browser' : 'build-dispose';
    expect(result).toMatchObject({ status: 'failed', failurePhase });
    expect(value.receipt()).toMatchObject({ status: 'failed', failurePhase });
    expect(value.disposeBuild).toHaveBeenCalledOnce();
    const log = value.written(SHARED_SEED_FAILURE_LOG);
    expect(log).toContain('private-build-dispose-error');
    if (projectFailed)
      expect(log).toContain('共有 seed の構成が失敗しました。');
    expect(JSON.stringify(value.receipt())).not.toContain(
      'private-build-dispose-error',
    );
  });

  it('guard列挙と全登録を照合してから4projectを順に実行し10件を集約する', async () => {
    const value = await setup();
    value.control.shouldBuildApp = true;
    const appBuild = createVerificationAppBuild(await realpath(value.root));
    const verification = vi.fn((project: string) => ({
      context: { ...verificationFixture().report.context, stageId: project },
      signal: new AbortController().signal,
      checkpoint: async () => {},
      onExit: () => {},
    }));
    const result = await runSharedSeed(value.root, [], {
      appBuild,
      verification,
    });
    expect(verification.mock.calls.flat()).toEqual(
      sharedSeedProjectSchema.options,
    );
    expect(
      vi.mocked(runSharedSeedProject).mock.calls.map((call) => call[5]),
    ).toEqual(verification.mock.results.map(({ value }) => value));
    expect(
      vi
        .mocked(runSharedSeedProject)
        .mock.calls.every((call) => call[2] === appBuild),
    ).toBe(true);
    expect(value.disposeBuild).not.toHaveBeenCalled();
    expect(existsSync(appBuild.distDirectory)).toBe(true);
    await appBuild.dispose();
    expect(result.status).toBe('passed');
    expect(result.results).toHaveLength(10);
    expect(result.projects.map((project) => project.runId)).toEqual([
      'run-1',
      'run-2',
      'run-3',
      'run-4',
    ]);
    expect(value.events).toEqual([
      'discover',
      'build',
      ...sharedSeedProjectSchema.options.flatMap((project) => [
        `start:${project}`,
        `closed:${project}`,
      ]),
    ]);
    expect(discover).toHaveBeenCalledWith({
      root: await realpath(value.root),
      profile: 'app',
      config: 'playwright.shared-seed.config.ts',
    });
    expect(validateSharedSeedDiscovery).toHaveBeenCalledWith(
      expect.objectContaining({ discovered: value.discovered }),
    );
    expect(
      vi
        .mocked(createSharedSeedSelection)
        .mock.calls.slice(0, 4)
        .map(([input]) => input.project),
    ).toEqual(sharedSeedProjectSchema.options);
    expect(aggregateSharedSeedResults).toHaveBeenCalledOnce();
    expect(value.receipt()).toMatchObject({
      status: 'passed',
      requestedProjects: sharedSeedProjectSchema.options,
    });
  });

  it('project終了後のspec変更検知をfailedにし、次projectを起動しない', async () => {
    const value = await setup();
    const operation = vi
      .mocked(runSharedSeedProject, { partial: true })
      .getMockImplementation();
    if (!operation) throw new Error('project mockがありません。');
    vi.mocked(runSharedSeedProject, { partial: true }).mockImplementation(
      async (...args) => {
        const result = await operation(...args);
        value.control.sourceChanged = true;
        return result;
      },
    );
    const result = await runSharedSeed(value.root);
    expect(result.status).toBe('failed');
    expect(captureSharedSeedSources).toHaveBeenCalledWith(
      await realpath(value.root),
      registrations,
    );
    expect(runSharedSeedProject).toHaveBeenCalledOnce();
    expect(aggregateSharedSeedResults).not.toHaveBeenCalled();
    expect(value.receipt()).toMatchObject({
      status: 'failed',
      phase: 'source-check',
      failurePhase: 'source-check',
      projects: [{ project: 'chromium', status: 'passed', runId: 'run-1' }],
    });
  });

  it('単独projectも全登録を先に照合しpartial-passedとして保存する', async () => {
    const value = await setup();
    const result = await runSharedSeed(value.root, [
      '--project',
      'chromium-auth',
    ]);
    expect(result).toMatchObject({ status: 'partial-passed', results: null });
    expect(result.projects).toHaveLength(1);
    expect(
      vi
        .mocked(createSharedSeedSelection)
        .mock.calls.slice(0, 4)
        .map(([input]) => input.project),
    ).toEqual(sharedSeedProjectSchema.options);
    expect(aggregateSharedSeedResults).not.toHaveBeenCalled();
    expect(value.receipt()).toMatchObject({
      status: 'partial-passed',
      requestedProjects: ['chromium-auth'],
    });
  });

  it('spec指定は、そのspecを持つprojectだけを起動しpartial-passedとして保存する', async () => {
    const value = await setup();
    const spec = 'e2e/smoke.spec.ts';
    const result = await runSharedSeed(value.root, ['--spec', spec]);
    expect(result).toMatchObject({ status: 'partial-passed', results: null });
    expect(
      vi
        .mocked(runSharedSeedProject)
        .mock.calls.map(([, input]) => [input.project, input.spec]),
    ).toEqual([
      ['chromium', spec],
      ['mobile-chrome', spec],
    ]);
    expect(aggregateSharedSeedResults).not.toHaveBeenCalled();
    expect(value.receipt()).toMatchObject({
      status: 'partial-passed',
      requestedProjects: ['chromium', 'mobile-chrome'],
      spec,
    });
  });

  it('どのprojectにも無いspecは、環境を起動せずに失敗する', async () => {
    const value = await setup();
    const result = await runSharedSeed(value.root, [
      '--spec',
      'e2e/unknown.spec.ts',
    ]);
    expect(result.status).toBe('failed');
    expect(runSharedSeedProject).not.toHaveBeenCalled();
    expect(value.written(SHARED_SEED_FAILURE_LOG)).toContain(
      'e2e/unknown.spec.ts',
    );
  });

  it('固定projectの検証成功は全件成功と診断成功から区別し、全登録を先に照合する', async () => {
    const value = await setup();
    const verification = vi.fn((project: string) => ({
      context: { ...verificationFixture().report.context, stageId: project },
      signal: new AbortController().signal,
      checkpoint: vi.fn(async () => {}),
      onExit: vi.fn(),
    }));
    const verifiedProjects = ['chromium', 'chromium-auth'] as const;
    const result = await runSharedSeed(value.root, [], {
      verification,
      verifiedProjects,
    });
    expect(result.status).toBe('verified-subset-passed');
    expect(result.projects.map(({ project }) => project)).toEqual(
      verifiedProjects,
    );
    expect(result.results).not.toBeNull();
    expect(aggregateSharedSeedResults).toHaveBeenCalledWith(
      expect.objectContaining({ verifiedProjects }),
    );
    expect(verification.mock.calls.flat()).toEqual(verifiedProjects);
    expect(value.receipt()).toMatchObject({
      status: 'verified-subset-passed',
      requestedProjects: verifiedProjects,
    });
    await expect(
      runSharedSeed(value.root, [], { verifiedProjects }),
    ).rejects.toThrow('指定が不正');
    await expect(
      runSharedSeed(value.root, ['--project', 'chromium'], {
        verification,
        verifiedProjects,
      }),
    ).rejects.toThrow('指定が不正');
  });

  it('project失敗時は完了した失敗証跡を保存し次projectを起動しない', async () => {
    const value = await setup();
    value.control.failedProject = 'mobile-chrome';
    value.control.shouldBuildApp = true;
    const result = await runSharedSeed(value.root);
    expect(result.status).toBe('failed');
    expect(runSharedSeedProject).toHaveBeenCalledTimes(2);
    expect(result.projects).toHaveLength(2);
    expect(aggregateSharedSeedResults).not.toHaveBeenCalled();
    expect(value.disposeBuild).toHaveBeenCalledOnce();
    expect(value.receipt()).toMatchObject({
      status: 'failed',
      projects: [
        { project: 'chromium', status: 'passed' },
        { project: 'mobile-chrome', status: 'failed' },
      ],
    });
  });

  it.each([
    'readiness',
    'evidence',
    'ui-cleanup',
  ])('%sの最初の失敗を後続source-checkで上書きしない', async (failurePhase) => {
    const value = await setup();
    value.control.failedProject = 'chromium';
    value.control.failurePhases = [failurePhase, 'credentials-cleanup'];
    const result = await runSharedSeed(value.root);
    expect(result).toMatchObject({
      status: 'failed',
      phase: 'source-check',
      failurePhase,
    });
    expect(value.receipt()).toMatchObject({ failurePhase });
    expect(runSharedSeedProject).toHaveBeenCalledOnce();
    expect(aggregateSharedSeedResults).not.toHaveBeenCalled();
  });

  it('stderrのパイプ切断が後から届いてもprojectと証跡保存を完了する', async () => {
    const value = await setup();
    let wasPipeErrorHandled = false;
    vi.mocked(process.stderr.write).mockImplementationOnce(() => {
      queueMicrotask(() => {
        wasPipeErrorHandled = process.stderr.emit(
          'error',
          Object.assign(new Error('closed pipe'), { code: 'EPIPE' }),
        );
      });
      return false;
    });

    await expect(
      runSharedSeed(value.root, ['--project', 'chromium']),
    ).resolves.toMatchObject({
      status: 'partial-passed',
    });
    expect(wasPipeErrorHandled).toBe(true);
    expect(value.events.at(-1)).toBe('closed:chromium');
    expect(value.receipt()).toMatchObject({ status: 'partial-passed' });
  });

  it('SIGINT handlerは共有signalを中断しcleanup完了前に次projectへ進まない', async () => {
    const value = await setup();
    value.control.waitingProject = 'mobile-chrome';
    value.control.shouldBuildApp = true;
    const beforeInt = process.listenerCount('SIGINT');
    const beforeTerm = process.listenerCount('SIGTERM');
    const running = runSharedSeed(value.root);
    await Promise.race([
      value.started.promise,
      running.then(() => {
        throw new Error('project開始前に実行が終了しました。');
      }),
    ]);
    try {
      const handler = vi
        .mocked(process.once)
        .mock.calls.find(([event]) => event === 'SIGINT')?.[1];
      if (!handler) throw new Error('中断handlerがありません。');
      handler();
      expect(value.signals[1]?.aborted).toBe(true);
      expect(value.events).toContain('closed:chromium');
      expect(value.events).not.toContain('closed:mobile-chrome');
      expect(value.disposeBuild).not.toHaveBeenCalled();
      expect(runSharedSeedProject).toHaveBeenCalledTimes(2);
      expect(value.receipt()).toMatchObject({
        status: 'running',
        phase: 'fixture-cleanup',
      });
    } finally {
      value.pending.release();
    }
    const result = await running;
    expect(result).toMatchObject({
      status: 'failed',
      phase: 'source-check',
      failurePhase: 'interrupted',
    });
    expect(value.receipt()).toMatchObject({ failurePhase: 'interrupted' });
    expect(value.events.at(-1)).toBe('closed:mobile-chrome');
    expect(runSharedSeedProject).toHaveBeenCalledTimes(2);
    expect(value.signals[1]?.aborted).toBe(true);
    expect(value.disposeBuild).toHaveBeenCalledOnce();
    expect(process.listenerCount('SIGINT')).toBe(beforeInt);
    expect(process.listenerCount('SIGTERM')).toBe(beforeTerm);
  });

  it.each([
    'discover',
    'build',
    'fingerprint',
    'missing',
  ] as const)('現在列挙の%s失敗を旧fingerprintで成功扱いしない', async (fault) => {
    const value = await setup();
    if (fault === 'discover') value.control.discoveryFailure = true;
    if (fault === 'build') value.control.buildFailure = true;
    if (fault === 'fingerprint') {
      const first = value.discovered.registered[0];
      if (!first) throw new Error('台帳が空です。');
      first.fingerprint = '0'.repeat(64);
    }
    if (fault === 'missing') value.discovered.registered.pop();
    const result = await runSharedSeed(value.root);
    expect(result.status).toBe('failed');
    expect(runSharedSeedProject).not.toHaveBeenCalled();
    expect(aggregateSharedSeedResults).not.toHaveBeenCalled();
    expect(JSON.stringify(value.receipt()).includes('private-')).toBe(false);
  });

  it.each([
    'initial',
    'discovery',
    'final',
  ] as const)('%sの証跡保存失敗から成功結果を返さない', async (phase) => {
    const value = await setup();
    value.control.saveFailure = phase;
    if (phase === 'discovery') {
      expect((await runSharedSeed(value.root)).status).toBe('failed');
      expect(runSharedSeedProject).not.toHaveBeenCalled();
    } else {
      await expect(runSharedSeed(value.root)).rejects.toThrow(
        'private-write-error',
      );
      if (phase === 'initial') expect(discover).not.toHaveBeenCalled();
    }
    if (value.hasReceipt())
      expect(value.receipt()).not.toMatchObject({ status: 'passed' });
  });

  it.each([
    'SCENARIO_E2E_BUILD_ID',
    'SCENARIO_E2E_RUN_ID',
    'SCENARIO_E2E_CREDENTIALS',
    'SCENARIO_E2E_SHARED_SEED_CONTEXT',
    'SCENARIO_E2E_SHARED_SEED_PROJECT',
  ])('既存runの%sを継承した起動を拒否する', async (key) => {
    const value = await setup();
    vi.stubEnv(key, 'existing-private-value');
    const result = await runSharedSeed(value.root);
    expect(result.status).toBe('failed');
    expect(discover).not.toHaveBeenCalled();
    expect(runSharedSeedProject).not.toHaveBeenCalled();
    expect(
      JSON.stringify(value.receipt()).includes('existing-private-value'),
    ).toBe(false);
  });
});
