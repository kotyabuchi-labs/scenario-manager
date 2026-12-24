import { isNil } from 'ramda';

import { legacyProjectSchema } from '../../e2e/fixtures/legacySchema';
import { discover } from './discover';
import { summarizeEnvironmentFailure } from './environmentDiagnostic';
import { writeFailureLog } from './failureLog';
import { readArtifact, writeArtifact } from './ledgerArtifacts';
import { buildLegacy } from './legacy';
import { verifyLegacyOrigins } from './legacyOrigin';
import { runLegacyProject } from './legacyProjectRun';
import { aggregateLegacyResults } from './legacyResults';
import {
  createLegacySelection,
  validateLegacyDiscovery,
} from './legacySelection';
import { assertLegacySources, captureLegacySources } from './legacySourceGuard';
import { writeProgressStderr } from './progressStderr';
import { createVerificationAppBuildScope } from './verificationAppBuild';

import { existsSync, rmSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import type { LegacyProject } from '../../e2e/fixtures/legacySchema';
import type { LegacyExecutionResult } from './legacyExecutionSchema';
import type { LegacyProgress } from './legacyProjectRun';
import type { VerificationAppBuild } from './verificationAppBuild';
import type { VerificationStageHooks } from './verificationContext';

const RECEIPT = 'test-results/quality/legacy-run.json';
export const LEGACY_FAILURE_LOG = 'test-results/quality/legacy-failure.log';
const DISCOVERY = 'test-results/quality/legacy-run-discovery.json';
const LOCAL_VARIABLES = [
  'SCENARIO_E2E_BUILD_ID',
  'SCENARIO_E2E_RUN_ID',
  'SCENARIO_E2E_CREDENTIALS',
  'SCENARIO_E2E_LEGACY_CONTEXT',
  'SCENARIO_E2E_LEGACY_PROJECT',
];

/** 指定project・specだけの診断実行はfull-suite成功として扱わない。 */
export const parseLegacyArguments = (
  args: string[],
): { projects: LegacyProject[]; spec?: string } => {
  const { values } = parseArgs({
    args,
    options: {
      project: { type: 'string', multiple: true },
      spec: { type: 'string', multiple: true },
    },
  });
  const [project, ...otherProjects] = values.project ?? [];
  const [spec, ...otherSpecs] = values.spec ?? [];
  if (otherProjects.length > 0 || otherSpecs.length > 0)
    throw new Error(
      '使用法: runLegacy.ts [--project <project>] [--spec <e2e/….spec.ts>]',
    );
  return {
    projects: isNil(project)
      ? [...legacyProjectSchema.options]
      : [legacyProjectSchema.parse(project)],
    ...(isNil(spec)
      ? {}
      : { spec: posix.normalize(spec.replaceAll('\\', '/')) }),
  };
};

/** 手元で流したときに、結果と原因を読む場所を示す。 */
export const describeLegacyResult = (
  root: string,
  result: {
    status: string;
    projects: { project: string; status: string; runId?: string }[];
  },
) => {
  const partial =
    result.status === 'partial-passed' ? '（一部だけの実行）' : '';
  const lines = [
    `旧 E2E: ${result.status === 'failed' ? '失敗' : '成功'}${partial}`,
    ...result.projects.map(({ project, status, runId }) => {
      const workdir = `test-results/environments/run-${runId ?? '?'}`;
      const log = `${workdir}/legacy-failure.log`;
      return `  ${project}: ${status === 'passed' ? '成功' : '失敗'}（環境の記録: ${workdir}/${existsSync(join(root, log)) ? `、失敗の原因: ${log}` : ''}）`;
    }),
  ];
  if (existsSync(join(root, LEGACY_FAILURE_LOG)))
    lines.push(`失敗の原因: ${LEGACY_FAILURE_LOG}`);
  return `${lines.join('\n')}\n`;
};

/** 現在の登録を照合し、同じビルドで4 projectを別の所有環境で順に実行する。 */
export const runLegacy = async (
  root: string,
  args: string[] = [],
  options: {
    appBuild?: VerificationAppBuild;
    verification?: (project: LegacyProject) => VerificationStageHooks;
    verifiedProjects?: readonly LegacyProject[];
  } = {},
) => {
  if (
    !isNil(options.verifiedProjects) &&
    (args.length !== 0 ||
      isNil(options.verification) ||
      options.verifiedProjects.length === 0 ||
      new Set(options.verifiedProjects).size !==
        options.verifiedProjects.length ||
      options.verifiedProjects.some(
        (project) => !legacyProjectSchema.safeParse(project).success,
      ))
  )
    throw new Error('検証projectの指定が不正です。');
  const { projects: requested, spec } = isNil(options.verifiedProjects)
    ? parseLegacyArguments(args)
    : {
        projects: legacyProjectSchema.options.filter((project) =>
          options.verifiedProjects?.includes(project),
        ),
      };
  let projects = requested;
  const worktreeRoot = await realpath(root);
  const controller = new AbortController();
  const interrupt = () => controller.abort();
  let buildScope:
    | ReturnType<typeof createVerificationAppBuildScope>
    | undefined;
  const failures: unknown[] = [];
  const state: {
    status:
      | 'running'
      | 'passed'
      | 'verified-subset-passed'
      | 'partial-passed'
      | 'failed';
    phase: string;
    failurePhase: string | null;
    progress: LegacyProgress | null;
    projects: Awaited<ReturnType<typeof runLegacyProject>>[];
    results: LegacyExecutionResult[] | null;
    failure: ReturnType<typeof summarizeEnvironmentFailure>;
  } = {
    status: 'running',
    phase: 'discovery',
    failurePhase: null,
    progress: null,
    projects: [],
    results: null,
    failure: null,
  };
  const save = () =>
    writeArtifact(
      worktreeRoot,
      RECEIPT,
      `${JSON.stringify(
        {
          schemaVersion: 1,
          stage: 'legacy-local',
          requestedProjects: projects,
          ...(isNil(spec) ? {} : { spec }),
          ...state,
        },
        null,
        2,
      )}\n`,
    );
  const announce = (progress: LegacyProgress) => {
    state.progress = progress;
    state.phase = progress.phase;
    save();
    writeProgressStderr(`[legacy-local] ${JSON.stringify(progress)}\n`);
  };
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  rmSync(join(worktreeRoot, LEGACY_FAILURE_LOG), { force: true });
  try {
    save();
    if (LOCAL_VARIABLES.some((key) => !isNil(process.env[key])))
      throw new Error('既存runの環境変数を引き継いだ起動はできません。');
    const read = (file: string): unknown => {
      const content = readArtifact(worktreeRoot, file);
      if (isNil(content)) throw new Error('旧suiteの移行台帳がありません。');
      return JSON.parse(content);
    };
    const legacy = read('e2e/ledger/legacy-tests.generated.json');
    const execution = read('e2e/ledger/legacy-execution.json');
    state.phase = 'origin-proof';
    await verifyLegacyOrigins(worktreeRoot, execution);
    state.phase = 'discovery';
    const sources = captureLegacySources(worktreeRoot, legacy);
    controller.signal.throwIfAborted();
    const currentLegacy = await buildLegacy(worktreeRoot, [
      await discover({
        root: worktreeRoot,
        profile: 'app',
        config: 'playwright.legacy-local.config.ts',
      }),
    ]);
    assertLegacySources(worktreeRoot, sources);
    const input = { legacy, execution, currentLegacy };
    validateLegacyDiscovery(input);
    // 一部projectの診断でも移行台帳と全projectの登録対応を先に確認する。
    const selections = legacyProjectSchema.options.map((project) =>
      createLegacySelection({ ...input, project }),
    );
    // specを持たないprojectは流すものが無いので、記録する対象からも外す。
    if (!isNil(spec)) {
      projects = requested.filter((project) =>
        selections.some(
          (selection) =>
            selection.project === project &&
            selection.entries.some(({ file }) => file === spec),
        ),
      );
      if (projects.length === 0)
        throw new Error(`指定したspecを流すprojectがありません: ${spec}`);
    }
    writeArtifact(
      worktreeRoot,
      DISCOVERY,
      `${JSON.stringify(currentLegacy, null, 2)}\n`,
    );
    buildScope = createVerificationAppBuildScope(
      worktreeRoot,
      options.appBuild,
    );
    for (const project of projects) {
      controller.signal.throwIfAborted();
      assertLegacySources(worktreeRoot, sources);
      announce({ project, phase: 'environment' });
      const result = await runLegacyProject(
        worktreeRoot,
        { ...input, project, spec },
        buildScope.appBuild,
        controller.signal,
        announce,
        options.verification?.(project),
      );
      state.projects.push(result);
      if (result.status !== 'passed' && !controller.signal.aborted)
        state.failurePhase = result.failurePhases[0] ?? result.phase;
      state.phase = 'source-check';
      assertLegacySources(worktreeRoot, sources);
      save();
      // 未回収の所有物がある状態で、次projectの環境を作らない。
      if (result.status !== 'passed')
        throw new Error('legacy projectが失敗しました。');
    }
    controller.signal.throwIfAborted();
    state.phase = 'aggregate';
    if (isNil(spec) && projects.length === legacyProjectSchema.options.length) {
      state.results = aggregateLegacyResults({
        ...input,
        projects: state.projects,
      });
      state.status = 'passed';
    } else if (!isNil(options.verifiedProjects)) {
      state.results = aggregateLegacyResults({
        ...input,
        projects: state.projects,
        verifiedProjects: projects,
      });
      state.status = 'verified-subset-passed';
    } else state.status = 'partial-passed';
  } catch (error) {
    // 後続の照合段階と、project内で最初に失敗した段階を区別する。
    state.failurePhase ??= controller.signal.aborted
      ? 'interrupted'
      : state.phase;
    // 生のSDKエラーや認証情報を公開receiptへ持ち込まない。
    state.failure = summarizeEnvironmentFailure(
      error,
      state.phase === 'locking',
    );
    failures.push(error);
    state.status = 'failed';
  } finally {
    try {
      await buildScope?.dispose();
    } catch (error) {
      failures.push(error);
      if (state.status !== 'failed') {
        state.phase = 'build-dispose';
        state.failurePhase = state.phase;
        state.status = 'failed';
      }
    } finally {
      process.removeListener('SIGINT', interrupt);
      process.removeListener('SIGTERM', interrupt);
    }
  }
  if (controller.signal.aborted && state.status !== 'failed') {
    state.failurePhase = 'interrupted';
    state.status = 'failed';
    failures.push(controller.signal.reason);
  }
  // 公開receiptには段階名だけを残し、削除失敗を含む原因は非公開ログに保存する。
  if (failures.length > 0)
    writeFailureLog(
      worktreeRoot,
      LEGACY_FAILURE_LOG,
      failures.length === 1
        ? failures[0]
        : new AggregateError(
            failures,
            'legacy実行とビルドの後始末に失敗しました。',
          ),
    );
  save();
  return state;
};

if (
  !isNil(process.argv[1]) &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  runLegacy(process.cwd(), process.argv.slice(2))
    .then(async (result) => {
      writeProgressStderr(
        describeLegacyResult(await realpath(process.cwd()), result),
      );
      process.stdout.write(
        `${JSON.stringify({
          status: result.status,
          phase: result.phase,
          failurePhase: result.failurePhase,
          failure: result.failure,
          projects: result.projects.map((value) => ({
            project: value.project,
            status: value.status,
            runId: value.runId,
          })),
        })}\n`,
      );
      if (result.status === 'failed') process.exitCode = 1;
    })
    .catch(() => {
      writeProgressStderr('legacy-local実行または証跡保存に失敗しました。\n');
      process.exitCode = 1;
    });
}
