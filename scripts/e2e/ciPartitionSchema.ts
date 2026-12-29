import { z } from 'zod';

import { githubEventPolicySchema } from './githubEventSchema';
import { gitShaSchema } from './gitObjects';
import {
  selectionDecisionSchema,
  selectionDigestSchema,
  selectionReasonSchema,
} from './selectionSchema';
import {
  verificationContextSchema,
  verificationPlanSchema,
} from './verificationSchema';

export const ciShardIdSchema = z.enum([
  'integration',
  'integration-2',
  'integration-3',

  'isolated',
  'isolated-2',
  'storybook',
  'storybook-2',
  'shared-seed-desktop',
  'shared-seed-mobile',
]);

export const ciWorkflowSchema = z.strictObject({
  runId: z.string().regex(/^[1-9][0-9]*$/u),
  attempt: z.number().int().positive(),
});

const keys = z.array(z.string().min(1));
const shard = z.strictObject({
  id: ciShardIdSchema,
  planDigest: selectionDigestSchema,
  requiredKeys: keys,
});

export const ciPartitionManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  workflow: ciWorkflowSchema,
  eventPolicy: githubEventPolicySchema,
  snapshotDigest: selectionDigestSchema,
  inputsDigest: selectionDigestSchema,
  fullCollectionDigest: selectionDigestSchema,
  fullPlanDigest: selectionDigestSchema,
  effectivePlanDigest: selectionDigestSchema,
  fullPlan: verificationPlanSchema,
  changeDecision: selectionDecisionSchema.nullable(),
  decisionDigest: selectionDigestSchema,
  fixedSmoke: z.strictObject({ requiredCaseIds: keys, smokeKeys: keys }),
  smokeReference: z
    .strictObject({
      revision: gitShaSchema,
      keyDigest: selectionDigestSchema,
    })
    .nullable(),
  runnerSelectionFallback: z.literal(true).optional(),
  projectionReasons: z.array(selectionReasonSchema),
  shards: z.tuple([
    shard.extend({ id: z.literal('integration') }),
    shard.extend({ id: z.literal('integration-2') }),
    shard.extend({ id: z.literal('integration-3') }),

    shard.extend({ id: z.literal('isolated') }),
    shard.extend({ id: z.literal('isolated-2') }),
    shard.extend({ id: z.literal('storybook') }),
    shard.extend({ id: z.literal('storybook-2') }),
    shard.extend({ id: z.literal('shared-seed-desktop') }),
    shard.extend({ id: z.literal('shared-seed-mobile') }),
  ]),
});

export const ciShardEnvelopeSchema = z.strictObject({
  schemaVersion: z.literal(1),
  shard: ciShardIdSchema,
  workflow: ciWorkflowSchema,
  manifestDigest: selectionDigestSchema,
  fullCollectionDigest: selectionDigestSchema,
  fullPlanDigest: selectionDigestSchema,
  verificationId: verificationContextSchema.shape.verificationId,
});

type CiShardId = z.infer<typeof ciShardIdSchema>;
type CiWorkflow = z.infer<typeof ciWorkflowSchema>;
type CiPartitionManifest = z.infer<typeof ciPartitionManifestSchema>;
type CiShardEnvelope = z.infer<typeof ciShardEnvelopeSchema>;

export type { CiPartitionManifest, CiShardEnvelope, CiShardId, CiWorkflow };
