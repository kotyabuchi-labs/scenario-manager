import { isNil } from 'ramda';

import { legacyProjectSchema } from '../../e2e/fixtures/legacySchema';
import { toPublicEnvironmentFailure } from './environmentStartFailure';
import { planGateRun, reportGateStage, reportGateStep } from './gateQueue';
import { readArtifact } from './ledgerArtifacts';
import { runIntegrationEnvironment } from './runIntegrationCheck';
import { runIsolatedCheck } from './runIsolatedCheck';
import { runLegacy } from './runLegacy';
import { runStorybookVerification } from './runStorybookVerification';
import { validateScheduleCheckEvidence } from './scheduleCheckEvidence';
import { createVerificationAppBuild } from './verificationAppBuild';
import {
  prepareVerificationStage,
  verificationStagePath,
} from './verificationContext';
import { hasReleasedStageResources } from './verificationRelease';
import { verificationReportSchema } from './verificationSchema';

import { relative } from 'node:path';

import type { prepareVerification } from './prepareVerification';
import type {
  PlaywrightRunnerSelection,
  RunnerSelection,
  VitestRunnerSelection,
} from './runnerSelection';
import type { VerificationStageHooks } from './verificationContext';
import type { VerificationReceipt } from './verificationReceiptSchema';
import type {
  VerificationContext,
  VerificationStageResult,
} from './verificationSchema';

type Preparation = Pick<
  Awaited<ReturnType<typeof prepareVerification>>,
  'plan' | 'inputs' | 'scheduleExpected' | 'integrationExpected'
>;
type RootContext = Omit<VerificationContext, 'stageId'>;

/** 全stageを先に確保し、未起動・途中停止したstageも結果から消さない。 */
export const runVerificationStages = async (input: {
  root: string;
  prepared: Preparation;
  context: RootContext;
  signal: AbortSignal;
  checkpoint: VerificationStageHooks['checkpoint'];
  selections?: readonly RunnerSelection[];
  continueAfterFailure?: boolean;
}) => {
  const { root, prepared, signal, checkpoint } = input;
  const definitions = [
    { id: 'integration', profile: 'integration', kind: 'integration' as const },
    { id: 'storybook', profile: 'storybook', kind: 'storybook' as const },
    { id: 'isolated', profile: 'isolated', kind: 'schedule' as const },
    ...legacyProjectSchema.options.map((project) => ({
      id: `app-${project}`,
      profile: 'app',
      kind: 'legacy' as const,
      project,
    })),
  ];
  const selectedDefinitions = definitions.filter((definition) =>
    [...prepared.plan.requirements, ...prepared.plan.allowedExtraTests].some(
      (entry) =>
        entry.profile === definition.profile &&
        (!('project' in definition) ||
          entry.test.project === definition.project),
    ),
  );
  const integrationSelection = input.selections?.find(
    (selection): selection is VitestRunnerSelection =>
      selection.kind === 'vitest' &&
      selection.expected.profile === 'integration',
  );
  const playwrightSelectionFor = (profile: string) =>
    input.selections?.find(
      (selection): selection is PlaywrightRunnerSelection =>
        selection.kind === 'playwright' &&
        selection.expected.profile === profile,
    );
  const stages: VerificationStageResult[] = selectedDefinitions.map(
    (definition) => {
      const context = { ...input.context, stageId: definition.id };
      prepareVerificationStage(root, context);
      const matches = (
        entry:
          | Preparation['plan']['requirements'][number]
          | Preparation['plan']['allowedExtraTests'][number],
      ) =>
        entry.profile === definition.profile &&
        (!('project' in definition) ||
          entry.test.project === definition.project);
      const requiredKeys = prepared.plan.requirements
        .filter(matches)
        .map(({ key }) => key);
      const extraKeys = prepared.plan.allowedExtraTests
        .filter(matches)
        .map(({ key }) => key);
      return {
        context,
        requiredKeys,
        extraKeys,
        report: null,
        exitCode: null,
        signal: null,
        evidence: {
          kind: definition.kind,
          context,
          checkedKeys: [...requiredKeys, ...extraKeys],
          result: { issues: [{ code: 'STAGE_NOT_RUN' }], counts: {} },
        },
        cleanup: null,
        processCleanup: { exited: false, errorCount: 0 },
      };
    },
  );
  const runs: NonNullable<VerificationReceipt['execution']>['runs'] = [];
  /** 環境が起動しなかった段は、テストの失敗と区別できるよう原因を添えて記録する。 */
  const record = (
    run: (typeof runs)[number],
    environment: Parameters<typeof toPublicEnvironmentFailure>[0],
  ) => {
    // 中断で止めた環境は起動の失敗に数えない。原因を分類できていれば、中断より前の失敗。
    const environmentFailure =
      dockerSignal.aborted && isNil(environment?.startFailure)
        ? undefined
        : toPublicEnvironmentFailure(environment);
    runs.push({
      ...run,
      ...(isNil(environmentFailure) ? {} : { environmentFailure }),
    });
  };
  const stageFor = (id: string) => {
    const stage = stages.find(({ context }) => context.stageId === id);
    if (isNil(stage)) throw new Error('予定したstageがありません。');
    return stage;
  };
  // Docker を使う列（integration → isolated → app-*）と Storybook の列を並行に流す。
  // 片方が止まったら、続けてよい場合を除いてもう片方にも中断を伝える。
  const dockerController = new AbortController();
  const storybookController = new AbortController();
  const dockerSignal = AbortSignal.any([signal, dockerController.signal]);
  const storybookSignal = AbortSignal.any([signal, storybookController.signal]);
  const hooksFor = (
    stage: VerificationStageResult,
    laneSignal: AbortSignal,
  ): VerificationStageHooks => ({
    context: stage.context,
    signal: laneSignal,
    checkpoint: (phase) => checkpoint(`${stage.context.stageId}:${phase}`),
    onExit: ({ exitCode, signal: exitSignal }) => {
      stage.exitCode = exitCode;
      stage.signal = exitSignal;
      stage.processCleanup.exited = true;
    },
  });
  const readReport = (stage: VerificationStageResult) => {
    try {
      const filename =
        stage.evidence.kind === 'integration'
          ? 'vitest.json'
          : 'playwright.json';
      const content = readArtifact(
        root,
        relative(root, verificationStagePath(root, stage.context, filename)),
      );
      stage.report = isNil(content) ? null : JSON.parse(content);
    } catch {
      stage.report = null;
    }
  };
  const progress = (value: Record<string, string>) => {
    try {
      process.stderr.write(
        `[e2e-verify] ${JSON.stringify({ ...value, verificationId: input.context.verificationId })}\n`,
      );
    } catch {
      /* 表示失敗で所有環境の後始末を妨げない。 */
    }
  };
  // 2つの列が並行するので、キューの表示には動いているstageをすべて出す。
  const activeStages = new Set<string>();
  const showActiveStages = () => {
    if (activeStages.size > 0) reportGateStage([...activeStages].join(' + '));
  };
  const announce = (id: string, laneSignal: AbortSignal) => {
    laneSignal.throwIfAborted();
    activeStages.add(id);
    showActiveStages();
    reportGateStep(id, 'running');
    progress({ stage: id });
  };
  // 重なった区間を測れるよう、stageの終わりも記録する。
  const finish = (id: string, status: string) => {
    activeStages.delete(id);
    showActiveStages();
    reportGateStep(id, status === 'passed' ? 'passed' : 'failed');
    progress({ stage: id, status: 'done' });
  };
  /** runnerが例外で抜けたとき、その列で動いていた段を失敗として閉じる。 */
  const failRunning = (ids: readonly string[]) => {
    for (const id of ids) if (activeStages.has(id)) finish(id, 'failed');
  };
  const hasIsolated = selectedDefinitions.some(({ id }) => id === 'isolated');
  const hasLegacy = selectedDefinitions.some(({ kind }) => kind === 'legacy');
  const appBuild =
    hasIsolated || hasLegacy ? createVerificationAppBuild(root) : undefined;
  const hasStage = (id: string) =>
    stages.some(({ context }) => context.stageId === id);
  // キューの表示に、この検証で流す段を全体の一覧として足す（announceと同じ名前）。
  planGateRun([
    ...(hasStage('integration') ? ['integration'] : []),
    ...(hasIsolated && !isNil(appBuild) ? ['isolated'] : []),
    ...(hasLegacy && !isNil(appBuild) ? ['app'] : []),
    ...(hasStage('storybook') ? ['storybook'] : []),
  ]);
  // Storybookは、isolatedがあればその終了後に起動する。PCの実測で、isolatedのfixture作成が
  // Storybookの起動と重なった区間で失敗したため。PCの実測ではlegacy（4構成）が約880秒、Storybookが約250秒で、
  // Storybookはlegacyの裏に収まる。legacyが無い計画ではisolatedの後に直列になる（Batch 3までと同じ）。
  // isolatedが無ければNextのビルド後（ビルドとCPUを取り合わないため）、ビルドも無ければintegrationの後に起動する。
  // Docker側が先へ進めなくなったときは、その時点で起動する。
  let openStorybook: () => void = () => undefined;
  const storybookReady = new Promise<void>((resolve) => {
    openStorybook = resolve;
  });
  if (!hasIsolated) void appBuild?.settled().then(openStorybook);

  const runDockerLane = async () => {
    const stop = () => storybookController.abort();
    try {
      if (stages.some(({ context }) => context.stageId === 'integration')) {
        const integration = stageFor('integration');
        announce('integration', dockerSignal);
        const integrationResult = await runIntegrationEnvironment(
          root,
          prepared.integrationExpected,
          hooksFor(integration, dockerSignal),
          integrationSelection,
        );
        readReport(integration);
        integration.cleanup = integrationResult.environment?.cleanup ?? null;
        if (!isNil(integrationResult.evidence))
          integration.evidence.result = integrationResult.evidence;
        record(
          {
            stageId: 'integration',
            runId: integrationResult.runId,
            status: integrationResult.status,
          },
          integrationResult.environment,
        );
        finish('integration', integrationResult.status);
        if (integrationResult.status !== 'passed') {
          integration.processCleanup.errorCount++;
          if (
            !input.continueAfterFailure ||
            !hasReleasedStageResources(integration)
          )
            return stop();
        }
      }
      if (isNil(appBuild)) openStorybook();

      if (hasIsolated && !isNil(appBuild)) {
        const isolated = stageFor('isolated');
        announce('isolated', dockerSignal);
        const isolatedSelection = playwrightSelectionFor('isolated');
        const isolatedResult = await runIsolatedCheck(root, {
          stage: 'schedule-browser',
          receipt: 'test-results/quality/schedule-check.json',
          label: 'schedule-check',
          config: 'playwright.isolated.config.ts',
          appBuild,
          verification: hooksFor(isolated, dockerSignal),
          ...(isolatedSelection ? { selection: isolatedSelection } : {}),
          validate: (value) =>
            validateScheduleCheckEvidence({
              ...value,
              expected: prepared.scheduleExpected,
            }),
        });
        readReport(isolated);
        isolated.cleanup = isolatedResult.environment?.cleanup ?? null;
        if (!isNil(isolatedResult.evidence))
          isolated.evidence.result = isolatedResult.evidence;
        record(
          {
            stageId: 'isolated',
            runId: isolatedResult.runId,
            status: isolatedResult.status,
          },
          isolatedResult.environment,
        );
        finish('isolated', isolatedResult.status);
        openStorybook();
        if (isolatedResult.status !== 'passed') {
          isolated.processCleanup.errorCount++;
          if (
            !input.continueAfterFailure ||
            !hasReleasedStageResources(isolated)
          )
            return stop();
        }
      }

      if (hasLegacy && !isNil(appBuild)) {
        announce('app', dockerSignal);
        const selectedProjects = legacyProjectSchema.options.filter((project) =>
          selectedDefinitions.some(
            (definition) =>
              'project' in definition && definition.project === project,
          ),
        );
        const legacy = await runLegacy(root, [], {
          appBuild,
          ...(selectedProjects.length === legacyProjectSchema.options.length
            ? {}
            : { verifiedProjects: selectedProjects }),
          verification: (project) =>
            hooksFor(stageFor(`app-${project}`), dockerSignal),
        });
        const expectedStatus =
          selectedProjects.length === legacyProjectSchema.options.length
            ? 'passed'
            : 'verified-subset-passed';
        const hasCompleteLegacyResult =
          legacy.status === expectedStatus &&
          !isNil(legacy.results) &&
          legacy.projects.length === selectedProjects.length &&
          selectedProjects.every(
            (project, index) => legacy.projects[index]?.project === project,
          );
        const legacyStages = legacy.projects.map((project) => {
          const stage = stageFor(`app-${project.project}`);
          readReport(stage);
          stage.cleanup = project.environment.cleanup;
          stage.evidence.result = {
            issues:
              project.status === 'passed' && hasCompleteLegacyResult
                ? []
                : [{ code: 'LEGACY_FAILED' }],
            counts: { total: project.results?.length ?? 0 },
            resultsChecked: hasCompleteLegacyResult,
          };
          if (project.status !== 'passed') stage.processCleanup.errorCount++;
          record(
            {
              stageId: stage.context.stageId,
              runId: project.runId ?? null,
              status: project.status,
            },
            project.environment,
          );
          return stage;
        });
        finish('app', hasCompleteLegacyResult ? 'passed' : 'failed');
        if (
          !hasCompleteLegacyResult &&
          (!input.continueAfterFailure ||
            !legacyStages.every(hasReleasedStageResources))
        )
          stop();
      }
    } catch {
      // 個別ownerのfinally完了後に到達する。未起動行も残して共通checkerへ渡す。
      failRunning(['integration', 'isolated', 'app']);
      stop();
    } finally {
      openStorybook();
    }
  };

  const runStorybookLane = async () => {
    if (!stages.some(({ context }) => context.stageId === 'storybook')) return;
    const stop = () => dockerController.abort();
    try {
      await untilReadyOrAborted(storybookReady, storybookSignal);
      const storybook = stageFor('storybook');
      announce('storybook', storybookSignal);
      const storybookResult = await runStorybookVerification(
        root,
        hooksFor(storybook, storybookSignal),
        playwrightSelectionFor('storybook'),
      );
      readReport(storybook);
      storybook.processCleanup = storybookResult.processCleanup;
      const storyReport = verificationReportSchema.safeParse(storybook.report);
      if (storyReport.success)
        storybook.evidence.result = {
          issues:
            storybookResult.status === 'passed'
              ? []
              : [{ code: 'STORYBOOK_FAILED' }],
          counts: {
            expected: storybook.requiredKeys.length,
            tests: storyReport.data.tests.length,
            passed: storyReport.data.tests.filter(
              (test) =>
                test.outcome === 'expected' &&
                test.results.length === 1 &&
                test.results.every(
                  (attempt) =>
                    attempt.status === 'passed' &&
                    attempt.retry === 0 &&
                    attempt.errorCount === 0,
                ),
            ).length,
          },
        };
      runs.push({
        stageId: 'storybook',
        runId: null,
        status: storybookResult.status,
      });
      finish('storybook', storybookResult.status);
      if (
        storybookResult.status !== 'passed' &&
        (!input.continueAfterFailure || !hasReleasedStageResources(storybook))
      )
        stop();
    } catch {
      failRunning(['storybook']);
      stop();
    }
  };

  try {
    await Promise.all([runDockerLane(), runStorybookLane()]);
  } finally {
    // 両方の列の後始末を待ってから消す。削除失敗の原因は呼び出し元が非公開ログに残す。
    await appBuild?.dispose();
  }
  // 終わった順に関係なく、記録はstageの固定順に並べる。
  const order = (stageId: string) =>
    stages.findIndex(({ context }) => context.stageId === stageId);
  runs.sort((left, right) => order(left.stageId) - order(right.stageId));
  return { stages, runs };
};

/** 開始の合図か中断のどちらかを待つ。中断なら例外にする。 */
const untilReadyOrAborted = async (
  ready: Promise<void>,
  signal: AbortSignal,
) => {
  signal.throwIfAborted();
  let onAbort: () => void = () => undefined;
  const aborted = new Promise<void>((resolve) => {
    onAbort = resolve;
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    await Promise.race([ready, aborted]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
  signal.throwIfAborted();
};
