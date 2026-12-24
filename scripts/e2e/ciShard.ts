import { isNil } from 'ramda';

import { createCiCheckError } from './ciCheckFailure';
import {
  assertCiUnchanged,
  captureCiInputs,
  readCiArtifact,
  readCiContext,
  readCiLedgers,
  writeCiArtifact,
} from './ciContext';
import { toPublicFailedTests } from './ciDiagnostics';
import {
  digestCiFullCollection,
  digestCiPartitionManifest,
  isEmptyPlan,
  validateCiPartitionManifest,
} from './ciPartition';
import {
  ciPartitionManifestSchema,
  ciShardEnvelopeSchema,
} from './ciPartitionSchema';
import { validateCiShardArtifacts } from './ciShardArtifacts';
import { buildInventory } from './inventory';
import { prepareVerificationDetails } from './prepareVerification';
import { selectedPreparation } from './selectedPreparation';
import { loadProductAndStorySources } from './source';
import { digestVerificationPlan } from './verificationPlanDigest';
import { loadVerificationArtifacts } from './verificationReceipt';
import { hasReleasedStageResources } from './verificationRelease';
import { runVerification } from './verificationRun';

import { isDeepStrictEqual } from 'node:util';

import type { CiProgress } from './ciDiagnostics';
import type { CiShardId } from './ciPartitionSchema';

/** workerも全登録を独立列挙し、plannerと一致したときだけ自分のownerを実行する。 */
export const runCiShard = async (
  root: string,
  env: NodeJS.ProcessEnv,
  shard: CiShardId,
  signal: AbortSignal,
  onProgress?: CiProgress,
) => {
  onProgress?.({ phase: 'context' });
  const context = await readCiContext(root, env);
  onProgress?.({ phase: 'manifest' });
  const rawManifest = ciPartitionManifestSchema.parse(
    readCiArtifact(root, 'plan/manifest.json'),
  );
  onProgress?.({ phase: 'inputs' });
  const initial = await captureCiInputs(root, context.eventPolicy);
  if (
    !isDeepStrictEqual(rawManifest.eventPolicy, context.eventPolicy) ||
    !isDeepStrictEqual(rawManifest.workflow, context.workflow) ||
    initial.snapshot.digest !== rawManifest.snapshotDigest ||
    initial.inputs.digest !== rawManifest.inputsDigest
  )
    throw new Error('CI workerのイベント・入力がplannerと一致しません。');
  onProgress?.({ phase: 'collection' });
  // 固定checkoutから1回だけ抽出し、静的証跡の照合と登録の列挙で使う。
  const inventory = buildInventory(...loadProductAndStorySources(root));
  onProgress?.({ phase: 'manifest' });
  const { manifest, plans } = validateCiPartitionManifest({
    manifest: rawManifest,
    ...(await readCiLedgers(
      root,
      context.eventPolicy,
      readCiArtifact(root, 'plan/static.json'),
      rawManifest,
      {
        bootstrapApproval: env.E2E_LEDGER_BOOTSTRAP_APPROVAL,
        ledgerRebaselineApproval: env.E2E_LEDGER_REBASELINE_APPROVAL,
        inputs: initial.inputs,
        inventory,
      },
    )),
  });
  // 空のshardはjobごと起動しない約束のため、起動されたら計画の取り違えとして止める。
  if (isEmptyPlan(plans[shard]))
    throw new Error(`plannerが空のshardを実行しようとしました: ${shard}`);
  onProgress?.({ phase: 'collection' });
  const prepared = await prepareVerificationDetails(root, {
    inputs: initial.inputs,
    collection: { inventory },
  });
  // どの比較で外れたかだけを固定名で残し、digestの値や差分は公開診断に出さない。
  if (prepared.inputs.digest !== manifest.inputsDigest)
    throw createCiCheckError('inputs-digest');
  if (digestVerificationPlan(prepared.plan) !== manifest.fullPlanDigest)
    throw createCiCheckError('plan-digest');
  if (
    digestCiFullCollection(
      prepared.discoveries,
      prepared.integrationCollection,
    ) !== manifest.fullCollectionDigest
  )
    throw createCiCheckError('collection-digest');
  const checkpoint = () =>
    assertCiUnchanged(root, env, context, initial).then(() => {});
  await checkpoint();
  signal.throwIfAborted();
  onProgress?.({ phase: 'execution' });
  const run = await runVerification(root, {
    ...selectedPreparation(
      prepared,
      { plan: plans[shard] },
      { shouldAllowFullProfile: true },
    ),
    mode: 'partial',
    signal,
    checkpoint,
    selection: {
      snapshotDigest: manifest.snapshotDigest,
      fullPlanDigest: manifest.fullPlanDigest,
      decisionDigest: manifest.decisionDigest,
    },
  });
  onProgress?.({
    phase: 'receipt',
    verificationId: run.verificationId,
    ...(run.verification
      ? {
          issueCount: run.verification.issues.length,
          failedTests: toPublicFailedTests(
            run.verification.issues,
            plans[shard],
            run.execution?.stages ?? [],
          ),
        }
      : {}),
    environmentFailures: (run.execution?.runs ?? []).flatMap(
      ({ stageId, environmentFailure }) =>
        isNil(environmentFailure) ? [] : [{ stageId, ...environmentFailure }],
    ),
    // 未起動stageやテスト失敗も後始末の照合条件を満たさないため、回収漏れと断定しない。
    cleanup:
      run.execution &&
      run.execution.stages.length > 0 &&
      run.execution.stages.every(hasReleasedStageResources)
        ? 'complete'
        : 'unknown',
  });
  const verified = loadVerificationArtifacts(root, run.verificationId);
  await checkpoint();
  signal.throwIfAborted();
  const envelope = ciShardEnvelopeSchema.parse({
    schemaVersion: 1,
    shard,
    workflow: context.workflow,
    manifestDigest: digestCiPartitionManifest(manifest),
    fullCollectionDigest: manifest.fullCollectionDigest,
    fullPlanDigest: manifest.fullPlanDigest,
    verificationId: run.verificationId,
  });
  validateCiShardArtifacts({
    manifest,
    shard,
    expectedPlan: plans[shard],
    envelope,
    verification: verified,
  });
  onProgress?.({ phase: 'artifacts', verificationId: run.verificationId });
  for (const [file, value] of Object.entries({
    'envelope.json': envelope,
    'plan.json': verified.plan,
    'receipt.json': verified.receipt,
    'inputs-start.json': verified.inputsStart,
    'inputs-end.json': verified.inputsEnd,
  }))
    writeCiArtifact(root, `${shard}/${file}`, value);
  return {
    status: 'passed' as const,
    phase: shard,
    verificationId: run.verificationId,
  };
};
