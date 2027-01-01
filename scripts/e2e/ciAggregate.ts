import {
  assertCiUnchanged,
  captureCiInputs,
  readCiArtifact,
  readCiContext,
  readCiLedgers,
  writeCiArtifact,
} from './ciContext';
import { aggregateCiPartition } from './ciPartitionAggregate';
import {
  ciPartitionManifestSchema,
  ciShardIdSchema,
} from './ciPartitionSchema';
import { buildInventory } from './inventory';
import { loadProductAndStorySources } from './source';

import type { CiProgress } from './ciDiagnostics';
import type { CiShardId } from './ciPartitionSchema';

/** job状態と個別IDの証拠を再検査して、必須checkを一つに集約する。 */
export const aggregateCiVerification = async (
  root: string,
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
  onProgress?: CiProgress,
) => {
  onProgress?.({ phase: 'aggregate' });
  // shardのjobは、空の計画でskipした場合を集約側で作り直した計画と照合する。
  if (
    [
      env.CI_PLANNER_RESULT,
      env.CI_TYPECHECK_BUILD_RESULT,
      env.CI_QUALITY_RESULT,
    ].some((result) => result !== 'success')
  )
    throw new Error('CIの必須jobが成功していません。');
  const jobResults = {
    planner: env.CI_PLANNER_RESULT ?? '',
    integration: env.CI_INTEGRATION_RESULT ?? '',
    'integration-2': env.CI_INTEGRATION_2_RESULT ?? '',
    'integration-3': env.CI_INTEGRATION_3_RESULT ?? '',

    isolated: env.CI_ISOLATED_RESULT ?? '',
    'isolated-2': env.CI_ISOLATED_2_RESULT ?? '',
    storybook: env.CI_STORYBOOK_RESULT ?? '',
    'storybook-2': env.CI_STORYBOOK_2_RESULT ?? '',
    'shared-seed-desktop': env.CI_SHARED_SEED_DESKTOP_RESULT ?? '',
    'shared-seed-mobile': env.CI_SHARED_SEED_MOBILE_RESULT ?? '',
  };
  onProgress?.({ phase: 'context' });
  const context = await readCiContext(root, env);
  onProgress?.({ phase: 'aggregate' });
  // fixturesを流さないのはdevelopのキューだけ。jobの条件が崩れて両者がずれたら、どちらの向きでも失敗にする。
  if (
    env.CI_FIXTURES_RESULT !==
    (context.eventPolicy.execution === 'static-only' ? 'skipped' : 'success')
  )
    throw new Error('CIの必須jobが成功していません。');
  onProgress?.({ phase: 'inputs' });
  const initial = await captureCiInputs(root, context.eventPolicy);
  onProgress?.({ phase: 'manifest' });
  const manifest = ciPartitionManifestSchema.parse(
    readCiArtifact(root, 'plan/manifest.json'),
  );
  if (
    initial.inputs.digest !== manifest.inputsDigest ||
    initial.snapshot.digest !== manifest.snapshotDigest
  )
    throw new Error('CI aggregateのcheckoutがplannerと一致しません。');
  onProgress?.({ phase: 'collection' });
  // plannerの成果物を使わず、照合済みのcheckoutから独立に抽出する。
  const inventory = buildInventory(...loadProductAndStorySources(root));
  onProgress?.({ phase: 'manifest' });
  const ledgers = await readCiLedgers(
    root,
    context.eventPolicy,
    readCiArtifact(root, 'plan/static.json'),
    manifest,
    {
      ledgerRebaselineApproval: env.E2E_LEDGER_REBASELINE_APPROVAL,
      inputs: initial.inputs,
      inventory,
    },
  );
  const shard = (id: CiShardId) => ({
    envelope: readCiArtifact(root, `${id}/envelope.json`),
    verification: {
      plan: readCiArtifact(root, `${id}/plan.json`),
      receipt: readCiArtifact(root, `${id}/receipt.json`),
      inputsStart: readCiArtifact(root, `${id}/inputs-start.json`),
      inputsEnd: readCiArtifact(root, `${id}/inputs-end.json`),
    },
  });
  onProgress?.({ phase: 'aggregate' });
  const result = aggregateCiPartition({
    manifest,
    ...context,
    ...ledgers,
    jobResults,
    // 成功したjobの成果物だけを読む。skipしたshardが空かどうかは集約が判定する。
    shards: Object.fromEntries(
      ciShardIdSchema.options
        .filter((id) => jobResults[id] === 'success')
        .map((id) => [id, shard(id)]),
    ),
  });
  await assertCiUnchanged(root, env, context, initial);
  signal.throwIfAborted();
  onProgress?.({ phase: 'artifacts' });
  writeCiArtifact(root, 'aggregate/receipt.json', result);
  return result;
};
