import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sharedSeedProjectSchema } from '../../e2e/fixtures/sharedSeedSchema';
import { runLocalCommand } from './environmentCommands';
import { acquireEnvironmentLock } from './environmentLock';
import { captureInputs } from './fingerprint';
import { rateLimitedStartFailure } from './fixtures/environmentStartFailure';
import { appFixture } from './fixtures/isolatedApp';
import { verificationFixture } from './fixtures/verification';
import { runVerificationStages } from './runVerificationStages';
import * as verificationAppBuild from './verificationAppBuild';
import {
  prepareVerificationDirectory,
  verificationStagePath,
} from './verificationContext';
import { verificationTestKey } from './verificationPlan';
import { digestVerificationPlan } from './verificationPlanDigest';
import { runVerification } from './verificationRun';
import { verificationReportSchema } from './verificationSchema';
import { verifyResults } from './verifyResults';

import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { SharedSeedProject } from '../../e2e/fixtures/sharedSeedSchema';
import type { prepareVerification } from './prepareVerification';
import type { runIsolatedCheck } from './runIsolatedCheck';
import type { runSharedSeed } from './runSharedSeed';
import type { VerificationAppBuild } from './verificationAppBuild';
import type { VerificationStageHooks } from './verificationContext';
import type { VerificationStageResult } from './verificationSchema';

const mocks = vi.hoisted(() => ({
  integration: vi.fn(),
  storybook: vi.fn(),
  isolated: vi.fn(),
  sharedSeed: vi.fn(),
  planGateRun: vi.fn(),
  reportGateStep: vi.fn(),
}));
vi.mock('./gateQueue', async (original) => ({
  ...(await original<typeof import('./gateQueue')>()),
  planGateRun: mocks.planGateRun,
  reportGateStep: mocks.reportGateStep,
}));
vi.mock('./runIntegrationCheck', () => ({
  runIntegrationEnvironment: mocks.integration,
}));
vi.mock('./runStorybookVerification', () => ({
  runStorybookVerification: mocks.storybook,
}));
vi.mock('./runIsolatedCheck', () => ({ runIsolatedCheck: mocks.isolated }));
vi.mock('./runSharedSeed', () => ({ runSharedSeed: mocks.sharedSeed }));
vi.mock('./environmentCommands', () => ({ runLocalCommand: vi.fn() }));

const roots: string[] = [];
const setup = () => {
  const base = verificationFixture();
  const source = base.plan.requirements[0];
  if (source === undefined) throw new Error('fixture不足');
  const { root, connection, workdir } = appFixture();
  roots.push(root);
  const { stageId: _stageId, ...context } = base.stage.context;
  prepareVerificationDirectory(root, context.verificationId);
  const definitions = [
    ['integration', 'integration', 'integration'],
    ['storybook', 'storybook', 'storybook'],
    ['isolated', 'isolated', 'chromium-auth'],
    ...sharedSeedProjectSchema.options.map((project) => [
      `app-${project}`,
      'app',
      project,
    ]),
  ];
  const requirements = definitions.map(([stageId, profile, project]) => {
    if (stageId === undefined || profile === undefined || project === undefined)
      throw new Error('fixture不足');
    const test = {
      ...source.test,
      testId: stageId,
      project,
      repeatEachIndex: 0,
    };
    return {
      ...source,
      kind: 'business' as const,
      key: verificationTestKey(profile, test),
      profile,
      test,
      dependencies: [],
    };
  });
  const prepared: Awaited<ReturnType<typeof prepareVerification>> = {
    plan: { schemaVersion: 1, requirements },
    inputs: {
      schemaVersion: 1,
      algorithm: 'sha256',
      root,
      rules: 'fixed-input-scope-v1-next16-template-v1',
      digest: context.inputDigest,
      files: [],
    },
    scheduleExpected: [],
    integrationExpected: [],
  };
  context.selectionDigest = digestVerificationPlan(prepared.plan);
  const controller = new AbortController();
  const checkpoint = vi.fn(async () => {});
  const save = (hooks: VerificationStageHooks) => {
    const entry = requirements.find(
      ({ test }) => test.testId === hooks.context.stageId,
    );
    if (entry === undefined) throw new Error('stage fixture不足');
    const vitest = entry.profile === 'integration';
    const report = verificationReportSchema.parse({
      ...base.report,
      context: hooks.context,
      profile: entry.profile,
      runner: vitest ? 'vitest' : 'playwright',
      version: vitest ? '4.1.12' : '1.57.0',
      tests: [
        {
          testId: entry.test.testId,
          file: entry.test.file,
          titlePath: entry.test.titlePath,
          line: entry.test.line,
          column: entry.test.column,
          project: entry.test.project,
          repeatEachIndex: entry.test.repeatEachIndex,
          expectedStatus: entry.test.expectedStatus,
          annotations: entry.test.annotations,
          outcome: 'expected',
          results: [
            { retry: 0, status: 'passed', errorCount: 0, annotations: [] },
          ],
          ...(vitest
            ? {
                vitest: {
                  options: {
                    mode: 'run',
                    fails: false,
                    concurrent: false,
                    retry: 0,
                    repeats: 0,
                  },
                  diagnostic: {
                    retryCount: 0,
                    repeatCount: 0,
                    flaky: false,
                    startTime: 1,
                    duration: 1,
                  },
                },
              }
            : {}),
        },
      ],
      ...(vitest
        ? {
            vitest: {
              unhandledErrorCount: 0,
              modules: [
                {
                  file: entry.test.file,
                  project: 'integration',
                  state: 'passed',
                  errorCount: 0,
                  suiteErrorCount: 0,
                },
              ],
            },
          }
        : {}),
    });
    writeFileSync(
      verificationStagePath(
        root,
        hooks.context,
        vitest ? 'vitest.json' : 'playwright.json',
      ),
      JSON.stringify(report),
    );
  };
  const closeAndSave = (hooks: VerificationStageHooks) => {
    save(hooks);
    hooks.onExit({ exitCode: 0, signal: null });
  };
  const evidence: VerificationStageResult['evidence']['result'] = {
    issues: [],
    counts: { expected: 1, tests: 1, passed: 1 },
  };
  const environment = { cleanup: structuredClone(base.stage.cleanup) };
  const result = () => ({
    status: 'passed',
    runId: '123456abcdef',
    environment: structuredClone(environment),
    evidence: structuredClone(evidence),
  });
  mocks.integration.mockImplementation(
    async (
      _root: string,
      _expected: unknown,
      hooks: VerificationStageHooks,
    ) => {
      closeAndSave(hooks);
      return result();
    },
  );
  mocks.storybook.mockImplementation(
    async (_root: string, hooks: VerificationStageHooks) => {
      closeAndSave(hooks);
      return {
        status: 'passed',
        exitCode: 0,
        signal: null,
        processCleanup: { exited: true, errorCount: 0 },
      };
    },
  );
  mocks.isolated.mockImplementation(
    async (
      _root: string,
      options: { verification: VerificationStageHooks },
    ) => {
      closeAndSave(options.verification);
      return result();
    },
  );
  const sharedSeedResult = (project: SharedSeedProject) => ({
    project,
    status: 'passed',
    runId: '123456abcdef',
    environment: structuredClone(environment),
    results: [{}],
  });
  mocks.sharedSeed.mockImplementation(
    async (
      _root: string,
      _args: string[],
      { verification }: SharedSeedOptions,
    ) => {
      const projects = sharedSeedProjectSchema.options.map((project) => {
        closeAndSave(verification(project));
        return sharedSeedResult(project);
      });
      return { status: 'passed', projects, results: [{}] };
    },
  );
  const input = {
    root,
    prepared,
    context,
    signal: controller.signal,
    checkpoint,
  };
  const check = (stages: unknown[]) =>
    verifyResults({
      plan: prepared.plan,
      verificationId: context.verificationId,
      selectionDigest: context.selectionDigest,
      inputDigestBefore: context.inputDigest,
      inputDigestAfter: context.inputDigest,
      stages,
    });
  return {
    input,
    check,
    closeAndSave,
    save,
    result,
    controller,
    connection,
    workdir,
    environment,
    sharedSeedResult,
  };
};

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

type SharedSeedOptions = Required<
  NonNullable<Parameters<typeof runSharedSeed>[2]>
>;
type IsolatedOptions = Pick<
  Required<Parameters<typeof runIsolatedCheck>[1]>,
  'appBuild' | 'verification'
>;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(runLocalCommand).mockResolvedValue('');
  vi.spyOn(process.stderr, 'write').mockReturnValue(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

describe('verification stage失敗の保持', () => {
  it('7stageを事前確保し各標準report・実close・境界結果を最終checkerへ接続する', async () => {
    const fixture = setup();
    const { stages, runs } = await runVerificationStages(fixture.input);
    expect(stages).toHaveLength(7);
    expect(runs).toHaveLength(7);
    expect(fixture.check(stages).issues).toEqual([]);
    expect(mocks.sharedSeed).toHaveBeenCalledWith(
      fixture.input.root,
      [],
      expect.objectContaining({ verification: expect.any(Function) }),
    );
  });

  it.each([
    'integration',
    'isolated',
    'app-chromium',
  ] as const)('%sの環境が起動に失敗したら、段階と原因を実行の記録に残す', async (stageId) => {
    const fixture = setup();
    const environment = {
      ...fixture.environment,
      failurePhase: 'start',
      startFailure: rateLimitedStartFailure,
    };
    const failed = { ...fixture.result(), status: 'failed', environment };
    if (stageId === 'integration') mocks.integration.mockResolvedValue(failed);
    else if (stageId === 'isolated') mocks.isolated.mockResolvedValue(failed);
    else
      mocks.sharedSeed.mockResolvedValue({
        status: 'failed',
        projects: [
          {
            ...fixture.sharedSeedResult('chromium'),
            status: 'failed',
            environment,
            results: null,
          },
        ],
        results: null,
      });
    const { runs } = await runVerificationStages(fixture.input);
    expect(runs.find((run) => run.stageId === stageId)).toMatchObject({
      status: 'failed',
      environmentFailure: { phase: 'start', start: rateLimitedStartFailure },
    });
    for (const run of runs)
      if (run.stageId !== stageId)
        expect(run).not.toHaveProperty('environmentFailure');
  });

  it('起動の途中で中断した環境は、起動の失敗として記録しない', async () => {
    const fixture = setup();
    mocks.integration.mockImplementation(async () => {
      fixture.controller.abort();
      return {
        ...fixture.result(),
        status: 'failed',
        environment: { ...fixture.environment, failurePhase: 'start' },
      };
    });
    const { runs } = await runVerificationStages(fixture.input);
    const run = runs.find(({ stageId }) => stageId === 'integration');
    expect(run?.status).toBe('failed');
    expect(run).not.toHaveProperty('environmentFailure');
  });

  it.each([
    'verified-subset-passed',
    'partial-passed',
    'passed',
  ] as const)('固定PC shardは%sの証拠を判定する', async (status) => {
    const fixture = setup();
    const { prepared, context } = fixture.input;
    prepared.plan.requirements = prepared.plan.requirements.filter(
      ({ profile, test }) =>
        profile === 'app' &&
        (test.project === 'chromium' || test.project === 'chromium-auth'),
    );
    context.selectionDigest = digestVerificationPlan(prepared.plan);
    mocks.sharedSeed.mockImplementation(
      async (
        _root: string,
        _args: string[],
        { verification, verifiedProjects }: SharedSeedOptions,
      ) => {
        expect(verifiedProjects).toEqual(['chromium', 'chromium-auth']);
        const projects = verifiedProjects.map((project) => {
          fixture.closeAndSave(verification(project));
          return fixture.sharedSeedResult(project);
        });
        return { status, projects, results: [{}] };
      },
    );
    const { stages, runs } = await runVerificationStages(fixture.input);
    expect(stages.map(({ context: stage }) => stage.stageId)).toEqual([
      'app-chromium',
      'app-chromium-auth',
    ]);
    expect(runs).toHaveLength(2);
    const issues = fixture.check(stages).issues;
    if (status === 'verified-subset-passed') expect(issues).toEqual([]);
    else
      expect(issues).toContainEqual(
        expect.objectContaining({ code: 'BOUNDARY_EVIDENCE_FAILED' }),
      );
  });

  it.each([
    'returned-failure',
    'throw',
  ])('runner %sで次のDBを起動せず未起動stageを残す', async (fault) => {
    const fixture = setup();
    mocks.integration.mockImplementation(
      async (
        _root: string,
        _expected: unknown,
        hooks: VerificationStageHooks,
      ) => {
        fixture.save(hooks);
        hooks.onExit({ exitCode: 7, signal: null });
        if (fault === 'throw') throw new Error('PRIVATE_RUNNER_FAILURE');
        return { ...fixture.result(), status: 'failed' };
      },
    );
    const result = await runVerificationStages(fixture.input);
    expect(result.stages).toHaveLength(7);
    expect(result.stages[0]).toMatchObject({
      exitCode: 7,
      processCleanup: { exited: true },
    });
    expect(
      result.stages
        .slice(1)
        .every(
          (stage) =>
            stage.report === null &&
            stage.evidence.result.issues.some(
              ({ code }) => code === 'STAGE_NOT_RUN',
            ),
        ),
    ).toBe(true);
    expect(mocks.storybook).not.toHaveBeenCalled();
    expect(mocks.isolated).not.toHaveBeenCalled();
    expect(mocks.sharedSeed).not.toHaveBeenCalled();
    expect(fixture.check(result.stages).issues.length).toBeGreaterThan(0);
    expect(JSON.stringify(result)).not.toContain('PRIVATE_RUNNER_FAILURE');
  });

  it('Storybook失敗で並行中の共有 seed を中断し、次のDBを作らない', async () => {
    const fixture = setup();
    let storybookDone: () => void = () => undefined;
    const storybookFinished = new Promise<void>((resolve) => {
      storybookDone = resolve;
    });
    mocks.storybook.mockImplementation(
      async (_root: string, hooks: VerificationStageHooks) => {
        fixture.save(hooks);
        hooks.onExit({ exitCode: 1, signal: null });
        storybookDone();
        return {
          status: 'failed',
          exitCode: 1,
          signal: null,
          processCleanup: { exited: true, errorCount: 0 },
        };
      },
    );
    const sharedSeedSignals: AbortSignal[] = [];
    mocks.sharedSeed.mockImplementation(
      async (
        _root: string,
        _args: string[],
        { verification }: SharedSeedOptions,
      ) => {
        const hooks = verification('chromium');
        sharedSeedSignals.push(hooks.signal);
        await storybookFinished;
        await nextTask();
        hooks.onExit({ exitCode: null, signal: 'SIGTERM' });
        return {
          status: 'failed',
          projects: [
            { ...fixture.sharedSeedResult('chromium'), status: 'failed' },
          ],
          results: null,
        };
      },
    );
    const { stages, runs } = await runVerificationStages(fixture.input);
    expect(runs.map(({ stageId, status }) => [stageId, status])).toEqual([
      ['integration', 'passed'],
      ['storybook', 'failed'],
      ['isolated', 'passed'],
      ['app-chromium', 'failed'],
    ]);
    expect(sharedSeedSignals[0]?.aborted).toBe(true);
    expect(fixture.input.signal.aborted).toBe(false);
    expect(stages[1]?.evidence.result.issues).toEqual([
      { code: 'STORYBOOK_FAILED' },
    ]);
    expect(stages.slice(4).every(({ report }) => report === null)).toBe(true);
    expect(fixture.check(stages).issues.length).toBeGreaterThan(0);
  });

  it('実onCloseがなければ子runnerのpassedから終了を捏造しない', async () => {
    const fixture = setup();
    mocks.integration.mockImplementation(
      async (
        _root: string,
        _expected: unknown,
        hooks: VerificationStageHooks,
      ) => {
        fixture.save(hooks);
        return fixture.result();
      },
    );
    const { stages } = await runVerificationStages(fixture.input);
    expect(stages[0]).toMatchObject({
      exitCode: null,
      signal: null,
      processCleanup: { exited: false },
    });
    expect(fixture.check(stages).issues).toContainEqual({
      code: 'RUNNER_EXIT_FAILED',
      subject: 'integration',
    });
  });

  it.each([
    'boundary',
    'cleanup',
    'missing-report',
    'stale-report',
  ])('%sを子の成功statusで隠さない', async (fault) => {
    const fixture = setup();
    mocks.integration.mockImplementation(
      async (
        _root: string,
        _expected: unknown,
        hooks: VerificationStageHooks,
      ) => {
        if (fault !== 'missing-report') {
          fixture.closeAndSave(hooks);
          if (fault === 'stale-report') {
            const stale = {
              ...hooks,
              context: { ...hooks.context, inputDigest: 'd'.repeat(64) },
            };
            fixture.save(stale);
          }
        } else hooks.onExit({ exitCode: 0, signal: null });
        const result = fixture.result();
        if (fault === 'boundary')
          result.evidence.issues.push({ code: 'ACTOR_REVERSED' });
        if (fault === 'cleanup' && result.environment.cleanup !== null)
          result.environment.cleanup.status = 'incomplete';
        return result;
      },
    );
    const { stages } = await runVerificationStages(fixture.input);
    expect(fixture.check(stages).issues.length).toBeGreaterThan(0);
    if (fault === 'boundary')
      expect(stages[0]?.evidence.result.issues).toEqual([
        { code: 'ACTOR_REVERSED' },
      ]);
    if (fault === 'cleanup')
      expect(stages[0]?.cleanup?.status).toBe('incomplete');
    if (fault === 'missing-report') expect(stages[0]?.report).toBeNull();
  });

  it('isolated失敗時の境界結果とcleanupを残し共有 seed を起動しない', async () => {
    const fixture = setup();
    mocks.isolated.mockImplementation(
      async (
        _root: string,
        options: { verification: VerificationStageHooks },
      ) => {
        await nextTask();
        fixture.closeAndSave(options.verification);
        return {
          ...fixture.result(),
          status: 'failed',
          evidence: {
            issues: [{ code: 'JOURNAL_INCOMPLETE' }],
            counts: { expected: 1, tests: 1, passed: 0 },
          },
        };
      },
    );
    const { stages, runs } = await runVerificationStages(fixture.input);
    // Storybookはisolatedの後に始めるので、isolatedが失敗したら起動しない。
    expect(runs.map(({ stageId }) => stageId)).toEqual([
      'integration',
      'isolated',
    ]);
    expect(mocks.storybook).not.toHaveBeenCalled();
    expect(stages[2]?.evidence.result.issues).toEqual([
      { code: 'JOURNAL_INCOMPLETE' },
    ]);
    expect(stages[2]?.cleanup).toEqual(fixture.environment.cleanup);
    expect(mocks.sharedSeed).not.toHaveBeenCalled();
    expect(fixture.check(stages).issues.length).toBeGreaterThan(0);
  });

  it('流す段をキューの段の一覧に足し、各段の始まりと終わりを報告する', async () => {
    const fixture = setup();
    await runVerificationStages(fixture.input);
    expect(mocks.planGateRun.mock.calls).toEqual([
      [['integration', 'isolated', 'app', 'storybook']],
    ]);
    for (const id of ['integration', 'isolated', 'app', 'storybook'])
      expect(
        mocks.reportGateStep.mock.calls.filter(([stepId]) => stepId === id),
      ).toEqual([
        [id, 'running'],
        [id, 'passed'],
      ]);
  });

  it('失敗した段を失敗として報告し、始めなかった段は報告しない', async () => {
    const fixture = setup();
    mocks.isolated.mockImplementation(
      async (
        _root: string,
        options: { verification: VerificationStageHooks },
      ) => {
        fixture.closeAndSave(options.verification);
        return { ...fixture.result(), status: 'failed' };
      },
    );
    await runVerificationStages(fixture.input);
    expect(mocks.reportGateStep.mock.calls).toEqual([
      ['integration', 'running'],
      ['integration', 'passed'],
      ['isolated', 'running'],
      ['isolated', 'failed'],
    ]);
  });

  it('全project個別passedでも共有 seed 全体の集約失敗を4stageへ残す', async () => {
    const fixture = setup();
    const success = mocks.sharedSeed.getMockImplementation();
    mocks.sharedSeed.mockImplementation(async (...args: unknown[]) => {
      const value: unknown = await success?.(...args);
      if (typeof value !== 'object' || value === null)
        throw new Error('fixture不足');
      return { ...value, status: 'failed', results: null };
    });
    const { stages } = await runVerificationStages(fixture.input);
    for (const stage of stages.slice(3)) {
      expect(stage.evidence.result.issues).toEqual([
        { code: 'SHARED_SEED_FAILED' },
      ]);
      expect(stage.evidence.result.resultsChecked).toBe(false);
    }
    expect(fixture.check(stages).issues.length).toBeGreaterThan(0);
  });

  it('開始前abortでは全stageを未起動で残し環境を作らない', async () => {
    const fixture = setup();
    fixture.controller.abort();
    const { stages, runs } = await runVerificationStages(fixture.input);
    expect(stages).toHaveLength(7);
    expect(runs).toEqual([]);
    expect(
      stages.every(
        ({ report, processCleanup }) =>
          report === null && !processCleanup.exited,
      ),
    ).toBe(true);
    expect(mocks.integration).not.toHaveBeenCalled();
  });
});

const deferred = () => {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const untilAborted = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) resolve();
    else signal.addEventListener('abort', () => resolve(), { once: true });
  });

describe('Storybookの列とDocker側の列の並行', () => {
  const buildWith = async (
    fixture: ReturnType<typeof setup>,
    appBuild: VerificationAppBuild,
    hooks: VerificationStageHooks,
  ) =>
    appBuild.build(structuredClone(fixture.connection), {
      signal: hooks.signal,
      log: join(fixture.workdir, 'build.private.log'),
    });
  const sharedSeedAfter = (
    fixture: ReturnType<typeof setup>,
    ready: Promise<void>,
    events: string[],
  ) => {
    mocks.sharedSeed.mockImplementation(
      async (
        _root: string,
        _args: string[],
        { appBuild, verification }: SharedSeedOptions,
      ) => {
        const hooks = verification('chromium');
        await buildWith(fixture, appBuild, hooks);
        await ready;
        if (hooks.signal.aborted) {
          hooks.onExit({ exitCode: null, signal: 'SIGTERM' });
          events.push('shared-seed-aborted');
          return {
            status: 'failed',
            projects: [
              { ...fixture.sharedSeedResult('chromium'), status: 'failed' },
            ],
            results: null,
          };
        }
        const projects = sharedSeedProjectSchema.options.map((project) => {
          fixture.closeAndSave(verification(project));
          return fixture.sharedSeedResult(project);
        });
        events.push('shared-seed-end');
        return { status: 'passed', projects, results: [{}] };
      },
    );
  };

  it('Storybookはisolatedの終わりを待って始まり、共有 seed の終わりは待たない。記録は固定順に並ぶ', async () => {
    const fixture = setup();
    const events: string[] = [];
    const releaseIsolated = deferred();
    const storybookStarted = deferred();
    const sharedSeedDone = deferred();
    mocks.storybook.mockImplementation(
      async (_root: string, hooks: VerificationStageHooks) => {
        events.push('storybook-start');
        storybookStarted.resolve();
        // Docker側が全部終わってから終える（終わった順と記録の順を食い違わせる）。
        await sharedSeedDone.promise;
        fixture.closeAndSave(hooks);
        events.push('storybook-end');
        return {
          status: 'passed',
          exitCode: 0,
          signal: null,
          processCleanup: { exited: true, errorCount: 0 },
        };
      },
    );
    mocks.isolated.mockImplementation(
      async (_root: string, { appBuild, verification }: IsolatedOptions) => {
        await buildWith(fixture, appBuild, verification);
        events.push('build-end');
        await nextTask();
        // ビルドが終わっても、isolatedの間はStorybookを始めない。
        expect(mocks.storybook).not.toHaveBeenCalled();
        await releaseIsolated.promise;
        fixture.closeAndSave(verification);
        events.push('isolated-end');
        return fixture.result();
      },
    );
    sharedSeedAfter(fixture, storybookStarted.promise, events);
    const sharedSeed = mocks.sharedSeed.getMockImplementation();
    mocks.sharedSeed.mockImplementation(async (...args: unknown[]) => {
      const value: unknown = await sharedSeed?.(...args);
      sharedSeedDone.resolve();
      return value;
    });
    const running = runVerificationStages(fixture.input);
    await vi.waitFor(() => expect(events).toContain('build-end'));
    releaseIsolated.resolve();
    const { stages, runs } = await running;
    expect(events).toEqual([
      'build-end',
      'isolated-end',
      'storybook-start',
      'shared-seed-end',
      'storybook-end',
    ]);
    expect(runs.map(({ stageId }) => stageId)).toEqual(
      stages.map(({ context }) => context.stageId),
    );
    expect(fixture.check(stages).issues).toEqual([]);
    const lines = vi
      .mocked(process.stderr.write)
      .mock.calls.map(([line]) => String(line))
      .filter((line) => line.startsWith('[e2e-verify]'));
    expect(lines).toContainEqual(
      expect.stringContaining('{"stage":"storybook","status":"done"'),
    );
    expect(lines).toContainEqual(
      expect.stringContaining('{"stage":"app","status":"done"'),
    );
  });

  it('isolatedが無い計画ではビルドの終わりを待ってStorybookを始める', async () => {
    const fixture = setup();
    const plan = fixture.input.prepared.plan;
    plan.requirements = plan.requirements.filter(
      ({ profile }) => profile !== 'isolated',
    );
    fixture.input.context.selectionDigest = digestVerificationPlan(plan);
    const events: string[] = [];
    const releaseBuild = deferred();
    vi.mocked(runLocalCommand).mockImplementation(async (_command, [cli]) => {
      // Next.js のビルドが最後
      if (cli?.endsWith('vite.js')) return '';
      events.push('build-start');
      await releaseBuild.promise;
      events.push('build-end');
      return '';
    });
    const storybookStarted = deferred();
    const storybook = mocks.storybook.getMockImplementation();
    mocks.storybook.mockImplementation(async (...args: unknown[]) => {
      events.push('storybook-start');
      storybookStarted.resolve();
      return storybook?.(...args);
    });
    sharedSeedAfter(fixture, storybookStarted.promise, events);
    const running = runVerificationStages(fixture.input);
    await vi.waitFor(() => expect(events).toContain('build-start'));
    await nextTask();
    expect(mocks.storybook).not.toHaveBeenCalled();
    releaseBuild.resolve();
    const { runs } = await running;
    expect(events).toEqual([
      'build-start',
      'build-end',
      'storybook-start',
      'shared-seed-end',
    ]);
    expect(runs).toHaveLength(6);
  });

  it('ビルドが無い計画ではintegrationの後にStorybookを始める', async () => {
    const fixture = setup();
    const plan = fixture.input.prepared.plan;
    plan.requirements = plan.requirements.filter(
      ({ profile }) => profile === 'integration' || profile === 'storybook',
    );
    fixture.input.context.selectionDigest = digestVerificationPlan(plan);
    const events: string[] = [];
    const integration = mocks.integration.getMockImplementation();
    mocks.integration.mockImplementation(async (...args: unknown[]) => {
      const value: unknown = await integration?.(...args);
      events.push('integration-end');
      return value;
    });
    const storybook = mocks.storybook.getMockImplementation();
    mocks.storybook.mockImplementation(async (...args: unknown[]) => {
      events.push('storybook-start');
      return storybook?.(...args);
    });
    const { runs } = await runVerificationStages(fixture.input);
    expect(events).toEqual(['integration-end', 'storybook-start']);
    expect(runs).toHaveLength(2);
  });

  it.each([
    'failed',
    'timeout',
  ] as const)('Docker側の共有 seed が%sならStorybookを中断し、後始末の記録を残す', async (fault) => {
    const fixture = setup();
    const storybookStarted = deferred();
    const storybookSignals: AbortSignal[] = [];
    mocks.storybook.mockImplementation(
      async (_root: string, hooks: VerificationStageHooks) => {
        storybookSignals.push(hooks.signal);
        storybookStarted.resolve();
        await untilAborted(hooks.signal);
        // 中断を受けたStorybookは6007の解放まで確かめて終わる。
        hooks.onExit({ exitCode: null, signal: 'SIGTERM' });
        return {
          status: 'failed',
          exitCode: null,
          signal: 'SIGTERM',
          processCleanup: { exited: true, errorCount: 0 },
        };
      },
    );
    mocks.sharedSeed.mockImplementation(
      async (
        _root: string,
        _args: string[],
        { appBuild, verification }: SharedSeedOptions,
      ) => {
        const hooks = verification('chromium');
        await buildWith(fixture, appBuild, hooks);
        await storybookStarted.promise;
        // 時間切れのrunnerはreportを残さずに終わる。
        if (fault === 'timeout')
          hooks.onExit({ exitCode: null, signal: 'SIGTERM' });
        else fixture.closeAndSave(hooks);
        return {
          status: 'failed',
          projects: [
            { ...fixture.sharedSeedResult('chromium'), status: 'failed' },
          ],
          results: null,
        };
      },
    );
    const { stages, runs } = await runVerificationStages(fixture.input);
    expect(storybookSignals[0]?.aborted).toBe(true);
    expect(fixture.input.signal.aborted).toBe(false);
    expect(runs.map(({ stageId, status }) => [stageId, status])).toEqual([
      ['integration', 'passed'],
      ['storybook', 'failed'],
      ['isolated', 'passed'],
      ['app-chromium', 'failed'],
    ]);
    expect(stages[1]?.processCleanup).toEqual({ exited: true, errorCount: 0 });
    expect(stages[1]?.signal).toBe('SIGTERM');
    expect(stages[3]?.cleanup).toEqual(fixture.environment.cleanup);
    expect(fixture.check(stages).issues.length).toBeGreaterThan(0);
  });

  it('親のsignalで中断すると、両方の列が後始末まで進みビルドを消す', async () => {
    const fixture = setup();
    const storybookStarted = deferred();
    const finished: string[] = [];
    const appBuilds: VerificationAppBuild[] = [];
    mocks.storybook.mockImplementation(
      async (_root: string, hooks: VerificationStageHooks) => {
        storybookStarted.resolve();
        await untilAborted(hooks.signal);
        hooks.onExit({ exitCode: null, signal: 'SIGINT' });
        finished.push('storybook');
        return {
          status: 'failed',
          exitCode: null,
          signal: 'SIGINT',
          processCleanup: { exited: true, errorCount: 0 },
        };
      },
    );
    mocks.sharedSeed.mockImplementation(
      async (
        _root: string,
        _args: string[],
        { appBuild, verification }: SharedSeedOptions,
      ) => {
        const hooks = verification('chromium');
        appBuilds.push(appBuild);
        await buildWith(fixture, appBuild, hooks);
        await storybookStarted.promise;
        fixture.controller.abort();
        await untilAborted(hooks.signal);
        hooks.onExit({ exitCode: null, signal: 'SIGINT' });
        finished.push('shared-seed');
        return {
          status: 'failed',
          projects: [
            { ...fixture.sharedSeedResult('chromium'), status: 'failed' },
          ],
          results: null,
        };
      },
    );
    const { runs } = await runVerificationStages(fixture.input);
    expect(finished.toSorted()).toEqual(['shared-seed', 'storybook']);
    expect(runs.map(({ stageId, status }) => [stageId, status])).toEqual([
      ['integration', 'passed'],
      ['storybook', 'failed'],
      ['isolated', 'passed'],
      ['app-chromium', 'failed'],
    ]);
    const appBuild = appBuilds[0];
    if (isNil(appBuild)) throw new Error('ビルドの所有者がありません。');
    expect(existsSync(appBuild.distDirectory)).toBe(false);
  });
});

describe('検証内の本番ビルド共有', () => {
  it.each([
    ['success', 5],
    ['isolated-failure', 1],
    ['shared-seed-failure', 3],
    ['shared-seed-interrupt', 3],
  ] as const)('%sでも環境lockの解放を待ってビルドを1回破棄する', async (mode, appCount) => {
    const fixture = setup();
    const { root } = fixture.input;
    const registryRoot = join(root, 'stage-locks');
    const createBuild = vi.spyOn(
      verificationAppBuild,
      'createVerificationAppBuild',
    );
    const dispose = vi.fn();
    const appBuilds: VerificationAppBuild[] = [];
    const buildAndRun = async (
      appBuild: VerificationAppBuild,
      hooks: VerificationStageHooks,
      status: 'passed' | 'failed',
    ) => {
      const { stageId } = hooks.context;
      appBuilds.push(appBuild);
      if (appBuilds.length === 1) {
        const remove = appBuild.dispose;
        vi.spyOn(appBuild, 'dispose').mockImplementation(async () => {
          dispose(readdirSync(registryRoot));
          await remove();
        });
      }
      const lock = await acquireEnvironmentLock({
        registryRoot,
        worktreeRoot: root,
        repoKey: root,
        runId: stageId,
        ownerNonce: stageId,
        projectId: stageId,
        ports: [],
      });
      try {
        await appBuild.build(structuredClone(fixture.connection), {
          signal: hooks.signal,
          log: join(fixture.workdir, 'build.private.log'),
        });
        expect(existsSync(appBuild.distDirectory)).toBe(true);
        fixture.closeAndSave(hooks);
        if (mode === 'shared-seed-interrupt' && stageId === 'app-mobile-chrome')
          fixture.controller.abort();
        return hooks.signal.aborted ? 'failed' : status;
      } finally {
        await lock.release();
      }
    };
    mocks.isolated.mockImplementation(
      async (_root: string, { appBuild, verification }: IsolatedOptions) => ({
        ...fixture.result(),
        status: await buildAndRun(
          appBuild,
          verification,
          mode === 'isolated-failure' ? 'failed' : 'passed',
        ),
      }),
    );
    mocks.sharedSeed.mockImplementation(
      async (
        _root: string,
        _args: string[],
        { appBuild, verification }: SharedSeedOptions,
      ) => {
        const projects = [];
        for (const project of sharedSeedProjectSchema.options) {
          const status = await buildAndRun(
            appBuild,
            verification(project),
            mode === 'shared-seed-failure' && project === 'mobile-chrome'
              ? 'failed'
              : 'passed',
          );
          projects.push({ ...fixture.sharedSeedResult(project), status });
          if (status === 'failed') return { status, projects, results: null };
        }
        return { status: 'passed', projects, results: [{}] };
      },
    );

    const { stages, runs } = await runVerificationStages(fixture.input);
    // isolatedが失敗したら、その後に始めるStorybookは起動しない。
    expect(runs).toHaveLength((mode === 'isolated-failure' ? 1 : 2) + appCount);
    expect(runs.at(-1)?.status).toBe(mode === 'success' ? 'passed' : 'failed');
    if (mode === 'success') expect(fixture.check(stages).issues).toEqual([]);
    const appBuild = appBuilds[0];
    if (isNil(appBuild)) throw new Error('ビルドの所有者がありません。');
    expect(createBuild).toHaveBeenCalledExactlyOnceWith(root);
    expect(appBuilds).toHaveLength(appCount);
    expect(appBuilds.every((build) => build === appBuild)).toBe(true);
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
    expect(dispose).toHaveBeenCalledExactlyOnceWith([]);
    expect(readdirSync(registryRoot)).toEqual([]);
    expect(existsSync(appBuild.distDirectory)).toBe(false);
    expect(existsSync(dirname(appBuild.tsconfigPath))).toBe(false);
  });

  it('appを使わない計画ではビルドの所有者を作らない', async () => {
    const fixture = setup();
    const plan = fixture.input.prepared.plan;
    plan.requirements = plan.requirements.filter(
      ({ profile }) => profile === 'integration' || profile === 'storybook',
    );
    fixture.input.context.selectionDigest = digestVerificationPlan(plan);
    const createBuild = vi.spyOn(
      verificationAppBuild,
      'createVerificationAppBuild',
    );
    const { runs } = await runVerificationStages(fixture.input);
    expect(runs).toHaveLength(2);
    expect(createBuild).not.toHaveBeenCalled();
  });

  it('ビルドの削除失敗を検証全体の失敗として保存し、原因は非公開ログに残す', async () => {
    const fixture = setup();
    const root = await realpath(fixture.input.root);
    const inputs = await captureInputs(root);
    const create = verificationAppBuild.createVerificationAppBuild;
    const dispose = vi.fn(async () => {
      throw new Error('private-build-dispose-error');
    });
    vi.spyOn(
      verificationAppBuild,
      'createVerificationAppBuild',
    ).mockImplementation((root) => ({ ...create(root), dispose }));
    const listeners = process.listenerCount('SIGINT');
    const result = await runVerification(root, {
      prepared: { ...fixture.input.prepared, inputs },
    });
    expect(mocks.sharedSeed).toHaveBeenCalledOnce();
    expect(dispose).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      status: 'failed',
      failure: 'VERIFICATION_FAILED',
    });
    expect(process.listenerCount('SIGINT')).toBe(listeners);
    const directory = join(
      root,
      'test-results',
      'verification',
      result.verificationId,
    );
    const receipt = readFileSync(join(directory, 'receipt.json'), 'utf8');
    expect(JSON.parse(receipt)).toEqual(result);
    expect(receipt).not.toContain('private-build-dispose-error');
    expect(readFileSync(join(directory, 'failure.log'), 'utf8')).toContain(
      'private-build-dispose-error',
    );
  });
});
