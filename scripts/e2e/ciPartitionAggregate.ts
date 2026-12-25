import { isNil } from 'ramda';

import {
  digestCiPartitionManifest,
  isEmptyPlan,
  validateCiPartitionManifest,
} from './ciPartition';
import {
  type CiShardId,
  type CiWorkflow,
  ciShardIdSchema,
  ciWorkflowSchema,
} from './ciPartitionSchema';
import { validateCiShardArtifacts } from './ciShardArtifacts';
import {
  type GithubEventPolicy,
  githubEventPolicySchema,
} from './githubEventSchema';

import { isDeepStrictEqual } from 'node:util';

import type { Ledger } from '../../e2e/ledger/schema';
import type { CiSmokeReference } from './ciBootstrap';
import type { TestRegistrations } from './testRegistrations';

type ShardArtifacts = {
  envelope: unknown;
  verification: Parameters<typeof validateCiShardArtifacts>[0]['verification'];
};

/**
 * 独立した各runの証拠を保存planに再照合し、全体の分割契約を検証する。
 * 作り直した計画が空のshardだけ、jobのskipと成果物なしを受け入れる。
 */
export const aggregateCiPartition = (input: {
  manifest: unknown;
  workflow: CiWorkflow;
  eventPolicy: GithubEventPolicy;
  jobResults: Record<'planner' | CiShardId, string>;
  ledger: Ledger;
  legacy: TestRegistrations;
  smokeReference?: CiSmokeReference;
  surfaceMigrationHistoryDigest?: string;
  shards: Partial<Record<CiShardId, ShardArtifacts>>;
}) => {
  if (input.jobResults.planner !== 'success')
    throw new Error('CIの必須jobが成功していません。');
  // 空のshardはplannerの出力でなく、manifestと台帳から作り直した計画で判定する。
  const { manifest, plans } = validateCiPartitionManifest(input);
  const ids = ciShardIdSchema.options;
  const isEmpty = (id: CiShardId) => isEmptyPlan(plans[id]);
  if (
    ids.some(
      (id) => input.jobResults[id] !== (isEmpty(id) ? 'skipped' : 'success'),
    )
  )
    throw new Error('CIの必須jobが成功していません。');
  const executed = ids.filter((id) => !isEmpty(id));
  if (
    Object.keys(input.shards).length !== executed.length ||
    executed.some((id) => !Object.hasOwn(input.shards, id))
  )
    throw new Error('CIの分割実行artifact集合が一致しません。');
  if (
    !isDeepStrictEqual(
      manifest.workflow,
      ciWorkflowSchema.parse(input.workflow),
    ) ||
    !isDeepStrictEqual(
      manifest.eventPolicy,
      githubEventPolicySchema.parse(input.eventPolicy),
    )
  )
    throw new Error(
      'CI manifestのworkflow attemptまたはイベントが一致しません。',
    );
  const manifestDigest = digestCiPartitionManifest(manifest);
  const seen = new Set<string>();
  const shards = manifest.shards
    .filter(({ id }) => !isEmpty(id))
    .map((shard) => {
      const { id } = shard;
      const artifacts = input.shards[id];
      if (isNil(artifacts)) throw new Error('CI分割実行artifactがありません。');
      const verified = validateCiShardArtifacts({
        manifest,
        shard: id,
        expectedPlan: plans[id],
        ...artifacts,
      });
      if (seen.has(verified.verificationId))
        throw new Error(
          'CI分割実行の由来またはverification IDが一致しません。',
        );
      seen.add(verified.verificationId);
      return verified;
    });
  return {
    schemaVersion: 1 as const,
    status: 'passed' as const,
    workflow: manifest.workflow,
    eventPolicy: manifest.eventPolicy,
    manifestDigest,
    snapshotDigest: manifest.snapshotDigest,
    inputsDigest: manifest.inputsDigest,
    fullCollectionDigest: manifest.fullCollectionDigest,
    fullPlanDigest: manifest.fullPlanDigest,
    effectivePlanDigest: manifest.effectivePlanDigest,
    smokeReference: manifest.smokeReference,
    coverageStatus: manifest.changeDecision?.coverageStatus ?? null,
    coverageGaps: manifest.changeDecision?.coverageGaps ?? [],
    integrationLegacyExecuted: false as const,
    shards,
    skippedShards: ids.filter(isEmpty),
  };
};
