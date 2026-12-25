import { isNil } from 'ramda';
import { z } from 'zod';

import { cleanupFixture } from '../../e2e/fixtures/fixtureCleanup';
import { createFixtureJournal } from '../../e2e/fixtures/fixtureManifest';
import {
  assertNoLeftoverSharedSeedState,
  withSharedSeedContext,
} from '../../e2e/fixtures/sharedSeedContext';
import { prepareSharedSeed } from '../../e2e/fixtures/sharedSeedPrepare';
import {
  cleanupSharedSeedPreferences,
  cleanupSharedSeedSessions,
} from '../../e2e/fixtures/sharedSeedSessionCleanup';
import {
  localCommandEnvironment,
  runLocalCommand,
} from './environmentCommands';
import {
  readEnvironmentCredentials,
  writeEnvironmentCredentials,
} from './environmentCredentials';
import { probeEnvironment } from './environmentProbe';
import { writeFailureLog } from './failureLog';
import { APP_PORT, withIsolatedApp } from './isolatedApp';
import { readArtifact } from './ledgerArtifacts';
import { playwrightSourceMapOptions } from './playwrightSourceMaps';
import { parseSharedSeedProjectResults } from './sharedSeedResults';
import { createSharedSeedSelection } from './sharedSeedSelection';
import {
  type VerificationStageHooks,
  verificationEnvironment,
} from './verificationContext';

import {
  lstat,
  mkdir,
  readFile,
  realpath,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';

import type { FixtureJournal } from '../../e2e/fixtures/fixtureManifest';
import type {
  FixtureActor,
  FixtureCleanup,
} from '../../e2e/fixtures/fixtureSchema';
import type { SharedSeedProject } from '../../e2e/fixtures/sharedSeedSchema';
import type { SharedSeedResult } from './sharedSeedResults';
import type { SharedSeedSelectionInput } from './sharedSeedSelection';
import type { VerificationAppBuild } from './verificationAppBuild';

const runtimeSchema = z.object({ dockerHost: z.string() });
const SCENARIO_FILTER_TAG_CASES = new Set([
  'scenario-filter-tag-query-sync',
  'scenario-filter-tag-ui-exclusion',
  'scenario-filter-tag-query-exclusion',
  'scenario-filter-tag-name-completion',
  'scenario-filter-controls-layout',
]);

type SharedSeedProgress = {
  project: SharedSeedProject;
  phase: string;
  runId?: string;
};

/** projectごとに空DB・actor・stateを作り、借りたビルドで起動したappの終了と環境の後始末を待つ。 */
export const runSharedSeedProject = async (
  root: string,
  input: SharedSeedSelectionInput & { project: SharedSeedProject },
  appBuild: VerificationAppBuild,
  signal: AbortSignal,
  onProgress?: (value: SharedSeedProgress) => void,
  verification?: VerificationStageHooks,
) => {
  const selection = createSharedSeedSelection(input);
  // 内側で記録済みの再throwだけを識別し、context自身の別の失敗は残す。
  const recordedOperationFailures = new Set<unknown>();
  const isRecordedOperationFailure = (error: unknown): boolean =>
    recordedOperationFailures.has(error) ||
    (error instanceof AggregateError &&
      error.errors.length > 0 &&
      error.errors.every((cause: unknown) =>
        isRecordedOperationFailure(cause),
      ));
  const state: {
    phase: string;
    runId?: string;
    results: SharedSeedResult[] | null;
    cleanup: FixtureCleanup | null;
    actor: FixtureActor | null;
    failurePhases: string[];
  } = {
    phase: 'environment',
    results: null,
    cleanup: null,
    actor: null,
    failurePhases: [],
  };
  const progress = (phase: string) => {
    state.phase = phase;
    try {
      onProgress?.({
        project: input.project,
        phase,
        ...(isNil(state.runId) ? {} : { runId: state.runId }),
      });
    } catch {
      // 表示失敗で所有stackの後始末を中断しない。
    }
  };
  assertNoLeftoverSharedSeedState(root);
  await verification?.checkpoint('before-environment');
  const environment = await probeEnvironment(
    root,
    isNil(verification)
      ? signal
      : AbortSignal.any([signal, verification.signal]),
    (value) => {
      if (!isNil(value.runId)) state.runId = value.runId;
      progress(value.phase);
    },
    async (manifest, environmentSignal) => {
      progress('credentials');
      const runtime = runtimeSchema.parse(
        JSON.parse(
          await readFile(join(manifest.workdir, 'runtime.json'), 'utf8'),
        ),
      );
      const raw = await runLocalCommand(
        'supabase',
        ['status', '-o', 'json', '--workdir', manifest.workdir],
        {
          cwd: root,
          env: localCommandEnvironment(process.env, runtime.dockerHost),
          signal: environmentSignal,
        },
      );
      const credentialsFile = writeEnvironmentCredentials(manifest, raw);
      const failures: unknown[] = [];
      try {
        const connection = readEnvironmentCredentials(root, credentialsFile);
        let journal: FixtureJournal | undefined;
        try {
          progress('seed');
          journal = await createFixtureJournal(connection, {
            project: input.project,
            workerIndex: 0,
            caseId: 'shared-seed-suite',
            retry: 0,
          });
          const seed = await prepareSharedSeed(connection, journal, {
            shouldSeedScenarioFilterTag: selection.entries.some(
              (entry) =>
                entry.file === 'e2e/scenarios/filter.spec.ts' &&
                SCENARIO_FILTER_TAG_CASES.has(entry.caseId),
            ),
          });
          state.actor = seed.actor.identity;
          await withSharedSeedContext(
            connection,
            journal,
            seed.actor,
            async (contextFile, context) => {
              const operationFailures: unknown[] = [];
              let browserFailed = false;
              try {
                await withIsolatedApp(
                  connection,
                  appBuild,
                  environmentSignal,
                  async (app) => {
                    const parent = join(root, 'test-results', 'shared-seed');
                    await mkdir(parent, { recursive: true, mode: 0o700 });
                    if (
                      (await lstat(parent)).isSymbolicLink() ||
                      (await realpath(parent)) !== parent
                    )
                      throw new Error('共有 seed の出力先が不正です。');
                    const directory = join(parent, manifest.runId);
                    await mkdir(directory, { mode: 0o700 });
                    const listFile = join(directory, 'tests.txt');
                    await writeFile(listFile, selection.testList, {
                      flag: 'wx',
                      mode: 0o600,
                    });
                    await verification?.checkpoint('before-tests');
                    progress('browser');
                    const cli = createRequire(
                      join(root, 'package.json'),
                    ).resolve('@playwright/test/cli');
                    const sourceMaps = await playwrightSourceMapOptions(cli);
                    try {
                      await runLocalCommand(
                        'node',
                        [
                          ...sourceMaps.args,
                          cli,
                          'test',
                          '--config',
                          'playwright.shared-seed.config.ts',
                          '--test-list',
                          listFile,
                        ],
                        {
                          cwd: root,
                          env: {
                            ...app.env,
                            ...sourceMaps.env,
                            ...(isNil(verification)
                              ? {}
                              : verificationEnvironment(verification.context)),
                            SCENARIO_E2E_CREDENTIALS: credentialsFile,
                            SCENARIO_E2E_SHARED_SEED_CONTEXT: contextFile,
                            SCENARIO_E2E_SHARED_SEED_PROJECT: input.project,
                          },
                          signal: app.signal,
                          onClose: verification?.onExit,
                          log: join(
                            manifest.workdir,
                            'shared-seed-browser.private.log',
                          ),
                        },
                      );
                    } catch {
                      browserFailed = true;
                      state.failurePhases.push('browser');
                    }
                    await verification?.checkpoint('after-tests');
                    progress('evidence');
                    const report = readArtifact(
                      root,
                      relative(root, join(directory, 'playwright.json')),
                    );
                    if (isNil(report))
                      throw new Error(
                        '共有 seed のブラウザーの結果がありません。',
                      );
                    state.results = parseSharedSeedProjectResults({
                      ...input,
                      report: JSON.parse(report),
                    });
                    if (browserFailed)
                      throw new Error(
                        '共有 seed のブラウザーのコマンドが失敗しました。',
                      );
                  },
                  (value) => progress(value.phase),
                );
              } catch (error) {
                // ブラウザ失敗は記録済み。証跡の処理も失敗した場合は別段階として残す。
                if (
                  !browserFailed ||
                  (state.phase === 'evidence' && isNil(state.results))
                )
                  state.failurePhases.push(state.phase);
                operationFailures.push(error);
              } finally {
                progress('ui-cleanup');
                for (const cleanup of [
                  cleanupSharedSeedSessions,
                  cleanupSharedSeedPreferences,
                ]) {
                  try {
                    await cleanup(connection, context);
                  } catch (error) {
                    state.failurePhases.push(state.phase);
                    operationFailures.push(error);
                  }
                }
              }
              if (operationFailures.length > 0) {
                const failure = new AggregateError(
                  operationFailures,
                  '共有 seed のアプリの実行または UI 行の後始末に失敗しました。',
                );
                recordedOperationFailures.add(failure);
                throw failure;
              }
            },
          );
        } catch (error) {
          if (!isRecordedOperationFailure(error))
            state.failurePhases.push(state.phase);
          failures.push(error);
        } finally {
          if (!isNil(journal)) {
            progress('fixture-cleanup');
            try {
              state.cleanup = await cleanupFixture(connection, journal);
              if (state.cleanup.status !== 'complete') {
                state.failurePhases.push(state.phase);
                failures.push(new Error('共有 seed の後始末が不完全です。'));
              }
            } catch (error) {
              state.failurePhases.push(state.phase);
              failures.push(error);
            }
          }
        }
      } catch (error) {
        state.failurePhases.push(state.phase);
        failures.push(error);
      } finally {
        try {
          await unlink(credentialsFile);
        } catch (error) {
          state.failurePhases.push('credentials-cleanup');
          failures.push(error);
        }
      }
      if (failures.length > 0) {
        const failure = new AggregateError(
          failures,
          '共有 seed の構成の実行または後始末に失敗しました。',
        );
        // 環境の管理側は例外を失敗として丸めるため、ここで原因を残してから投げる
        writeFailureLog(
          root,
          relative(root, join(manifest.workdir, 'shared-seed-failure.log')),
          failure,
        );
        throw failure;
      }
    },
    [APP_PORT],
  );
  // cleanup進捗で上書きせず、project固有の記録がない場合は環境側の失敗段階を引き継ぐ。
  if (state.failurePhases.length === 0 && !isNil(environment.failurePhase))
    state.failurePhases.push(environment.failurePhase);
  try {
    await verification?.checkpoint('after-cleanup');
  } catch {
    state.failurePhases.push('input-check');
  }
  const passed =
    state.failurePhases.length === 0 &&
    environment.passed &&
    !isNil(state.results) &&
    state.cleanup?.status === 'complete';
  return {
    project: input.project,
    status: passed ? ('passed' as const) : ('failed' as const),
    environment,
    ...state,
  };
};

export type { SharedSeedProgress };
