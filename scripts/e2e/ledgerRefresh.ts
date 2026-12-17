import { isNil } from 'ramda';

import {
  baselineDigest,
  baselineSchema,
  checkBaseline,
  isNewSourceDiagnostic,
  serializeBaseline,
} from './baseline';
import {
  evaluateCriteriaCoverage,
  readCriteriaComparison,
  serializeCriteriaPending,
} from './criteriaCoverage';
import { captureInputs, compareInputs } from './fingerprint';
import { captureGitSnapshot } from './gitSnapshot';
import { serializeInventory } from './inventory';
import { parseArtifact, readArtifact, writeArtifact } from './ledgerArtifacts';
import { buildApprovalRequest } from './ledgerRebaseline';
import { ARTIFACTS, collectStaticState } from './staticGate';
import { readSurfaceStateAtRevision, SURFACE_ARTIFACTS } from './surfaceGate';
import {
  captureSurfaceLineChanges,
  changedSurfaceTargets,
} from './surfaceLineChanges';
import {
  assertSurfaceMigrationUnchanged,
  checkSurfacePending,
  serializeSurfacePending,
  surfacePendingKey,
} from './surfaceMigration';
import {
  surfaceMigrationSchema,
  surfacePendingSchema,
} from './surfaceMigrationSchema';
import { SURFACE_RULE_DIGEST } from './surfaceProjection';
import { readRevisionFile, resolveRevisions } from './trustedRevision';

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const assertLocalWriter = () => {
  if (process.env.CI || process.env.GITHUB_ACTIONS === 'true')
    throw new Error('CIでは台帳を更新できません。');
};

const readWorkingSurfaceState = (root: string) => {
  const pending = readArtifact(root, SURFACE_ARTIFACTS.pending);
  const migration = readArtifact(root, SURFACE_ARTIFACTS.migration);
  if (isNil(pending) && isNil(migration)) return null;
  return {
    pending: surfacePendingSchema.parse(
      parseArtifact(pending, SURFACE_ARTIFACTS.pending),
    ),
    migration: surfaceMigrationSchema.parse(
      parseArtifact(migration, SURFACE_ARTIFACTS.migration),
    ),
  };
};

const captureWriterState = async (
  root: string,
  revisions: { base: string; head: string },
) => {
  const inputs = await captureInputs(root);
  const { snapshot } = captureGitSnapshot({
    root,
    base: revisions.base,
    expectedHead: revisions.head,
    mode: 'local',
    runtimeInputPaths: inputs.files.map(({ path }) => path),
  });
  return { inputs, snapshotDigest: snapshot.digest };
};

const assertWriterUnchanged = async (
  root: string,
  revisions: { base: string; head: string },
  initial: Awaited<ReturnType<typeof captureWriterState>>,
) => {
  const current = await captureWriterState(root, revisions);
  if (
    current.snapshotDigest !== initial.snapshotDigest ||
    Object.values(compareInputs(initial.inputs, current.inputs)).some(
      (paths) => paths.length > 0,
    )
  )
    throw new Error('台帳の候補生成中に固定入力が変化しました。');
};

/** 固定HEADと作業ツリーを照合して、通常更新または作り直しの候補を保存する。 */
export const refreshLedger = async (
  root: string,
  mode: 'update' | 'rebaseline',
  base = 'HEAD',
) => {
  assertLocalWriter();
  const previous = readArtifact(root, ARTIFACTS.baseline);
  if (isNil(previous)) throw new Error('保存済みcore baselineがありません。');
  baselineSchema.parse(parseArtifact(previous, ARTIFACTS.baseline));
  const revisions = await resolveRevisions({
    root,
    base,
    env: process.env,
  });
  const initial = await captureWriterState(root, revisions);
  // 作り直しは比較元と、通常更新は固定HEADと比べる。ゲートの比較相手と揃える。
  const coreCompared = baselineSchema.parse(
    parseArtifact(
      readRevisionFile(
        root,
        mode === 'rebaseline' ? revisions.base : revisions.head,
        ARTIFACTS.baseline,
      ),
      ARTIFACTS.baseline,
    ),
  );
  const state = await collectStaticState(
    root,
    mode === 'rebaseline' ? revisions : { ...revisions, base: revisions.head },
  );
  const coreIssues = checkBaseline({
    base: coreCompared,
    head: state.baseline,
    current: state.baseline.items,
  });
  // coreの作り直しでは、解析器が呼び先を確定できない診断の入れ替えだけを受け入れる。
  const issues =
    mode === 'rebaseline'
      ? coreIssues.filter((issue) => !isNewSourceDiagnostic(issue))
      : coreIssues;
  if (issues.length)
    throw new Error(`不足を増やす更新はできません: ${JSON.stringify(issues)}`);
  const criteria =
    mode === 'update'
      ? evaluateCriteriaCoverage(
          state.criteriaState,
          readCriteriaComparison(root, revisions.head),
        )
      : undefined;
  if (criteria?.issues.length)
    throw new Error(
      `criteria の不足基準を更新できません: ${JSON.stringify(criteria.issues)}`,
    );
  const history = readSurfaceStateAtRevision(root, revisions.head);
  const working = readWorkingSurfaceState(root);
  if (isNil(history) || isNil(working))
    throw new Error('固定HEADと作業ツリーのUI移行履歴が必要です。');
  if (history.migration.ruleDigest !== SURFACE_RULE_DIGEST)
    throw new Error('UI必須化の規則が変更されています');
  let approvalRequest: ReturnType<typeof buildApprovalRequest> | undefined;
  if (mode === 'rebaseline') {
    assertSurfaceMigrationUnchanged(history.migration, working.migration);
    const compared = readSurfaceStateAtRevision(root, revisions.base);
    if (isNil(compared))
      throw new Error('作り直しの比較元にUI移行履歴がありません。');
    const added = checkSurfacePending({
      base: compared,
      head: { pending: state.surfacePending, migration: working.migration },
      current: state.surfacePending,
      allowDiagnostics: true,
      isSiteChanged: changedSurfaceTargets(
        state.inventory.surfaceAnalysis,
        () =>
          state.surfaceChanges ??
          captureSurfaceLineChanges(root, revisions.base),
      ),
    });
    const core = coreIssues
      .filter(isNewSourceDiagnostic)
      .map(({ subject }) => subject);
    if (core.length || added.length)
      approvalRequest = buildApprovalRequest({
        core,
        surface: added.map(surfacePendingKey),
      });
  } else {
    checkSurfacePending({
      base: history,
      head: { pending: state.surfacePending, migration: working.migration },
      current: state.surfacePending,
      isSiteChanged: changedSurfaceTargets(
        state.inventory.surfaceAnalysis,
        () =>
          state.surfaceChanges ??
          captureSurfaceLineChanges(root, revisions.head),
      ),
    });
  }
  const pending = serializeSurfacePending(state.surfacePending);
  const shouldCreateCoreMigrations = isNil(
    readArtifact(root, ARTIFACTS.migrations),
  );
  await assertWriterUnchanged(root, revisions, initial);
  // すべての検証が終わってから保存する。これは検査合格やレビュー承認ではない。
  writeArtifact(root, ARTIFACTS.inventory, serializeInventory(state.inventory));
  writeArtifact(
    root,
    ARTIFACTS.legacy,
    `${JSON.stringify(state.legacy, null, 2)}\n`,
  );
  writeArtifact(root, ARTIFACTS.baseline, serializeBaseline(state.baseline));
  if (!isNil(criteria))
    writeArtifact(
      root,
      ARTIFACTS.criteriaPending,
      serializeCriteriaPending(criteria.pending),
    );
  writeArtifact(root, SURFACE_ARTIFACTS.pending, pending);
  if (shouldCreateCoreMigrations)
    writeArtifact(
      root,
      ARTIFACTS.migrations,
      `${JSON.stringify({ schemaVersion: 1, entries: [] }, null, 2)}\n`,
    );
  return {
    mode,
    pendingItems: state.baseline.items.length,
    ...(mode === 'update'
      ? {
          baselineDigest: baselineDigest(state.baseline),
          reviewRequired: false,
        }
      : {}),
    ...(isNil(approvalRequest) ? {} : { approvalRequest }),
  };
};

const runLedgerRefresh = async (root: string, args: string[]) => {
  const [mode, flag, base] = args;
  if (
    args.length === 3 &&
    flag === '--base' &&
    !isNil(base) &&
    base.length > 0 &&
    !base.startsWith('-')
  ) {
    if (mode === 'rebaseline') return refreshLedger(root, mode, base);
  }
  if (args.length === 1 && mode === 'update') return refreshLedger(root, mode);
  throw new Error(
    '使用法: ledgerRefresh.ts update または ledgerRefresh.ts rebaseline --base <ref>',
  );
};

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  runLedgerRefresh(process.cwd(), process.argv.slice(2))
    .then((result) => process.stdout.write(`${JSON.stringify(result)}\n`))
    .catch((error: unknown) => {
      process.stderr.write(
        `${error instanceof Error ? error.message : '台帳の更新に失敗しました'}\n`,
      );
      process.exitCode = 1;
    });
}
