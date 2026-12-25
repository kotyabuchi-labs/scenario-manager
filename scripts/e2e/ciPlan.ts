import { isNil } from 'ramda';

import {
  assertCiUnchanged,
  captureCiInputs,
  readCiContext,
  readCiLedgers,
  writeCiArtifact,
} from './ciContext';
import {
  createCiPartitionManifest,
  digestCiFullCollection,
  isEmptyPlan,
} from './ciPartition';
import { ciShardIdSchema } from './ciPartitionSchema';
import { PlaywrightSelectionRepresentationError } from './playwrightTestList';
import { prepareChangedVerification } from './prepareChangedVerification';
import { selectedPreparation } from './selectedPreparation';
import { assertNoOpDecision } from './selectionNoOp';
import { prepareVerificationDirectory } from './verificationContext';

import { randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import type { CiProgress } from './ciDiagnostics';

/**
 * 全体M1と変更選択を完了してから、同じ入力に対する分割manifestを公開する。
 * lint・型・純粋testはE2Eの計画に使わないため別jobで並行させ、最終ゲートがそれらの成功を要求する。
 */
export const planCiVerification = async (
  root: string,
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
  onProgress?: CiProgress,
) => {
  onProgress?.({ phase: 'context' });
  const context = await readCiContext(root, env);
  onProgress?.({ phase: 'inputs' });
  const initial = await captureCiInputs(root, context.eventPolicy);
  const id = randomBytes(6).toString('hex');
  prepareVerificationDirectory(root, id);
  const checkpoint = () =>
    assertCiUnchanged(root, env, context, initial).then(() => {});
  onProgress?.({ phase: 'static-ledger' });
  const selection = await prepareChangedVerification({
    root,
    prefix: `test-results/verification/${id}`,
    deferRunnerSelection: true,
    onPhase: (phase) => onProgress?.({ phase }),
    env,
    signal,
  });
  if (
    !isDeepStrictEqual(selection.eventPolicy, context.eventPolicy) ||
    selection.capture.snapshot.digest !== initial.snapshot.digest ||
    selection.prepared.inputs.digest !== initial.inputs.digest
  )
    throw new Error('CI選択の由来が品質前段と一致しません。');
  const endSnapshot = await selection.checkpoint('ci-plan');
  if (
    context.eventPolicy.event === 'pull_request' &&
    selection.decision.mode === 'docs-only'
  )
    assertNoOpDecision({
      ...selection,
      snapshot: selection.capture.snapshot,
      endSnapshot,
      fullPlan: selection.prepared.plan,
      legacy: selection.prepared.legacy,
    });
  onProgress?.({ phase: 'manifest' });
  const binding = {
    workflow: context.workflow,
    snapshotDigest: initial.snapshot.digest,
    inputsDigest: initial.inputs.digest,
  };
  const staticReport = { ...selection.staticReport, ...binding };
  const partitionInput = {
    ...context,
    ...(await readCiLedgers(root, context.eventPolicy, staticReport, binding, {
      bootstrapApproval: env.E2E_LEDGER_BOOTSTRAP_APPROVAL,
      ledgerRebaselineApproval: env.E2E_LEDGER_REBASELINE_APPROVAL,
      inputs: initial.inputs,
      inventory: selection.inventory,
    })),
    snapshotDigest: initial.snapshot.digest,
    inputsDigest: initial.inputs.digest,
    fullCollectionDigest: digestCiFullCollection(
      selection.prepared.discoveries,
      selection.prepared.integrationCollection,
    ),
    fullPlan: selection.prepared.plan,
    changeDecision:
      context.eventPolicy.event === 'pull_request' ? selection.decision : null,
  };
  const validateRunnerSelection = (
    partition: ReturnType<typeof createCiPartitionManifest>,
  ) => {
    for (const id of ciShardIdSchema.options)
      if (!isEmptyPlan(partition.plans[id]))
        selectedPreparation(
          selection.prepared,
          { plan: partition.plans[id] },
          { shouldAllowFullProfile: true },
        );
  };
  let partition = createCiPartitionManifest(partitionInput);
  try {
    validateRunnerSelection(partition);
  } catch (error) {
    if (!(error instanceof PlaywrightSelectionRepresentationError)) throw error;
    partition = createCiPartitionManifest({
      ...partitionInput,
      runnerSelectionFallback: true,
    });
    validateRunnerSelection(partition);
  }
  const { manifest } = partition;
  const activeShards = ciShardIdSchema.options.filter(
    (id) => !isEmptyPlan(partition.plans[id]),
  );
  await checkpoint();
  signal.throwIfAborted();
  onProgress?.({ phase: 'artifacts' });
  writeCiArtifact(root, 'plan/manifest.json', manifest);
  writeCiArtifact(root, 'plan/static.json', staticReport);
  return {
    status: 'passed' as const,
    phase: 'plan',
    workflow: context.workflow,
    head: context.eventPolicy.head,
    // 空のshardは最終ゲートが計画を作り直して照合する。
    activeShards,
    // 緑でも全件を確かめたとは限らないので、選んだ範囲と回した分をジョブのログで分かるようにする。
    selection: isNil(manifest.changeDecision)
      ? null
      : {
          mode: manifest.changeDecision.mode,
          requiredCount: manifest.shards.flatMap(
            ({ requiredKeys }) => requiredKeys,
          ).length,
          coverageStatus: manifest.changeDecision.coverageStatus,
          coverageGapCodes: [
            ...new Set(
              manifest.changeDecision.coverageGaps.map(({ code }) => code),
            ),
          ].sort(),
        },
  };
};
