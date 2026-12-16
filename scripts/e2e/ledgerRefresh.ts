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
import { legacyManifestSchema } from './legacy';
import { ARTIFACTS, collectStaticState } from './staticGate';
import {
  prepareSurfaceMigration,
  readSurfaceStateAtRevision,
  SURFACE_ARTIFACTS,
} from './surfaceGate';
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
import { isDeepStrictEqual } from 'node:util';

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
  mode: 'bootstrap' | 'update' | 'rebaseline',
  base = 'HEAD',
) => {
  assertLocalWriter();
  const previous = readArtifact(root, ARTIFACTS.baseline);
  if (mode === 'bootstrap') {
    if (!isNil(previous))
      throw new Error('baselineは既に存在します。bootstrapで上書きできません');
    throw new Error(
      'e2e:ledger:bootstrapはv1専用の旧コマンドです。v2の初期化には使用できません。',
    );
  }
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
  const state = await collectStaticState(root);
  const coreIssues = checkBaseline({
    base: coreCompared,
    head: state.baseline,
    current: state.baseline.items,
  });
  // 作り直しでは、解析器が呼び先を確定できない診断の入れ替えだけを受け入れる。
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
    // 作り直しでも、比較元に無い契約不足は保存しない（ゲートも承認があっても拒否する）。
    const compared = readSurfaceStateAtRevision(root, revisions.base);
    if (isNil(compared))
      throw new Error('作り直しの比較元にUI移行履歴がありません。');
    const known = new Set(compared.pending.items.map(surfacePendingKey));
    const added = state.surfacePending.items.filter(
      (item) => !known.has(surfacePendingKey(item)),
    );
    const addedDeficiencies = added.filter(
      (item) => item.category === 'deficiency',
    );
    if (addedDeficiencies.length)
      throw new Error(
        `作り直しで契約不足を増やせません: ${addedDeficiencies.length}件`,
      );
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

/** 旧v1を同じ抽出器で観測し、許容集合の再生成を専用移行だけに限定する。 */
const prepareInitialSurfaceLegacy = (
  root: string,
  head: string,
  currentInput: Awaited<ReturnType<typeof collectStaticState>>['legacy'],
) => {
  const headLegacy = legacyManifestSchema.parse(
    parseArtifact(
      readRevisionFile(root, head, ARTIFACTS.legacy),
      ARTIFACTS.legacy,
    ),
  );
  const workingText = readArtifact(root, ARTIFACTS.legacy);
  const workingLegacy = legacyManifestSchema.parse(
    parseArtifact(workingText, ARTIFACTS.legacy),
  );
  const current = legacyManifestSchema.parse(currentInput);
  const fixed = (manifest: typeof current) => [
    manifest.tests,
    manifest.setups,
    manifest.groups,
  ];
  if (
    !isDeepStrictEqual(fixed(headLegacy), fixed(workingLegacy)) ||
    !isDeepStrictEqual(fixed(headLegacy), fixed(current))
  )
    throw new Error(
      'UI初期移行ではlegacyの未登録test・setup・groupを変更できません。',
    );
  const identity = (manifest: typeof current) =>
    manifest.registered.map((entry) => ({
      ...entry,
      fingerprint: undefined,
    }));
  if (!isDeepStrictEqual(identity(headLegacy), identity(current)))
    throw new Error('UI初期移行では登録済testのidentityを変更できません。');
  if (
    !isDeepStrictEqual(workingLegacy.registered, headLegacy.registered) &&
    !isDeepStrictEqual(workingLegacy.registered, current.registered)
  )
    throw new Error(
      '作業ツリーの登録済test metadataが移行候補と一致しません。',
    );
  const contents = `${JSON.stringify(current, null, 2)}\n`;
  return { contents, shouldWrite: !isDeepStrictEqual(workingLegacy, current) };
};

export const migrateSurfaceLedger = async (root: string, base: string) => {
  assertLocalWriter();
  const revisions = await resolveRevisions({ root, base, env: process.env });
  const initial = await captureWriterState(root, revisions);
  if (!isNil(readSurfaceStateAtRevision(root, revisions.head)))
    throw new Error('固定HEADにUI初期移行が既に記録されています。');
  const savedPending = readArtifact(root, SURFACE_ARTIFACTS.pending);
  const savedMigration = readArtifact(root, SURFACE_ARTIFACTS.migration);
  const hasSurfaceArtifact = !isNil(savedPending) || !isNil(savedMigration);
  const state = await collectStaticState(root);
  const legacy = prepareInitialSurfaceLegacy(
    root,
    revisions.head,
    state.legacy,
  );
  const candidate = await prepareSurfaceMigration({
    root,
    revisions,
    state,
    artifacts: ARTIFACTS,
  });
  const inventory = serializeInventory(state.inventory);
  const pending = serializeSurfacePending(candidate.pending);
  const migration = `${JSON.stringify(candidate.migration, null, 2)}\n`;
  const isComplete = !isNil(savedPending) && !isNil(savedMigration);
  if (hasSurfaceArtifact) {
    const inventoryMatches =
      readArtifact(root, ARTIFACTS.inventory) === inventory;
    const surfaceMatches = isComplete
      ? (() => {
          const working = readWorkingSurfaceState(root);
          return (
            !isNil(working) &&
            serializeSurfacePending(working.pending) === pending &&
            isDeepStrictEqual(working.migration, candidate.migration)
          );
        })()
      : (isNil(savedPending) || savedPending === pending) &&
        (isNil(savedMigration) || savedMigration === migration);
    if (!inventoryMatches || !surfaceMatches)
      throw new Error('作業ツリーのUI初期移行候補が固定観測と一致しません。');
  }
  await assertWriterUnchanged(root, revisions, initial);
  if (
    candidate.receipt.surfaceMigrationSnapshotDigest !== initial.snapshotDigest
  )
    throw new Error('UI初期移行の観測と保存前の固定入力が一致しません。');
  if (!hasSurfaceArtifact) writeArtifact(root, ARTIFACTS.inventory, inventory);
  if (isNil(savedPending))
    writeArtifact(root, SURFACE_ARTIFACTS.pending, pending);
  if (isNil(savedMigration))
    writeArtifact(root, SURFACE_ARTIFACTS.migration, migration);
  if (legacy.shouldWrite)
    writeArtifact(root, ARTIFACTS.legacy, legacy.contents);
  return {
    mode: 'migrate-surface',
    ...candidate.receipt,
    pendingItems: candidate.pending.items.length,
    reviewRequired: true,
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
    if (mode === 'migrate-surface') return migrateSurfaceLedger(root, base);
    if (mode === 'rebaseline') return refreshLedger(root, mode, base);
  }
  if (args.length === 1 && (mode === 'bootstrap' || mode === 'update'))
    return refreshLedger(root, mode);
  throw new Error(
    '使用法: ledgerRefresh.ts bootstrap|update または ledgerRefresh.ts migrate-surface|rebaseline --base <ref>',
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
