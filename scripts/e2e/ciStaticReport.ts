import { isNil } from 'ramda';
import { z } from 'zod';

import { baselineDigest, baselineSchema } from './baseline';
import { ciPartitionManifestSchema } from './ciPartitionSchema';
import { githubEventPolicySchema } from './githubEventSchema';
import { parseArtifact, readArtifact } from './ledgerArtifacts';
import { ARTIFACTS } from './staticGate';
import { assertSurfaceReceipt, surfaceReceiptSchema } from './surfaceReceipt';

import { isDeepStrictEqual } from 'node:util';

import type { InputFingerprint } from './fingerprint';
import type { GithubEventPolicy } from './githubEventSchema';
import type { Inventory } from './inventorySchema';

const staticBindingSchema = ciPartitionManifestSchema.pick({
  workflow: true,
  snapshotDigest: true,
  inputsDigest: true,
});

const reportSchema = z.object({
  ...staticBindingSchema.shape,
  ...surfaceReceiptSchema.shape,
  status: z.literal('passed'),
  mode: z.literal('ci'),
  base: z.string(),
  head: z.string(),
  eventPolicy: githubEventPolicySchema,
  issues: z.array(z.unknown()).length(0),
  baselineDigest: z.string().regex(/^[a-f0-9]{64}$/),
});

type CiStaticReportOptions = {
  ledgerRebaselineApproval?: string | undefined;
  inputs?: InputFingerprint;
  inventory: Inventory;
};

/** 静的ゲート成果物の欠落・古いイベント・別baselineも集約で拒否する。 */
export const assertCiStaticReport = (
  root: string,
  raw: unknown,
  policy: GithubEventPolicy,
  binding: CiStaticBinding,
  options: CiStaticReportOptions,
) => {
  const report = reportSchema.parse(raw);
  if (
    !isDeepStrictEqual(report.workflow, binding.workflow) ||
    report.snapshotDigest !== binding.snapshotDigest ||
    report.inputsDigest !== binding.inputsDigest ||
    (!isNil(options.inputs) && options.inputs.digest !== binding.inputsDigest)
  )
    throw new Error(
      'CI静的検査のworkflow attemptまたは固定入力が一致しません。',
    );
  const baseline = baselineSchema.parse(
    parseArtifact(readArtifact(root, ARTIFACTS.baseline), ARTIFACTS.baseline),
  );
  const base = policy.staticBase.sha;
  if (
    !isDeepStrictEqual(report.eventPolicy, policy) ||
    report.head !== policy.head ||
    report.base !== base ||
    report.baselineDigest !== baselineDigest(baseline)
  )
    throw new Error(
      'CI静的検査の由来が現在のイベント・baselineと一致しません。',
    );
  assertSurfaceReceipt({
    root,
    policy,
    report,
    baselinePath: ARTIFACTS.baseline,
    inventory: options.inventory,
    ledgerRebaselineApproval: options.ledgerRebaselineApproval,
  });
  return report;
};

type CiStaticBinding = z.infer<typeof staticBindingSchema>;
export type { CiStaticBinding, CiStaticReportOptions };
