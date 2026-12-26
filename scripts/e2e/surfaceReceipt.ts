import { isNil } from 'ramda';
import { z } from 'zod';

import {
  baselineSchema,
  checkBaseline,
  isNewSourceDiagnostic,
} from './baseline';
import { gitShaSchema } from './gitObjects';
import { parseArtifact } from './ledgerArtifacts';
import { verifyLedgerRebaselineApproval } from './ledgerRebaseline';
import { readSurfaceStateAtRevision } from './surfaceGate';
import { createSurfaceTargetChangeCheck } from './surfaceLineChanges';
import {
  checkSurfacePending,
  surfaceMigrationDigest,
  surfacePendingDigest,
  surfacePendingKey,
} from './surfaceMigration';
import { SURFACE_RULE_DIGEST } from './surfaceProjection';
import { readRevisionFile } from './trustedRevision';

import type { GithubEventPolicy } from './githubEventSchema';
import type { Inventory } from './inventorySchema';

const digest = z.string().regex(/^[a-f0-9]{64}$/u);
export const surfaceReceiptSchema = z.strictObject({
  surfacePendingDigest: digest,
  surfaceMigrationDigest: digest,
  observationBaseSha: gitShaSchema,
});

type SurfaceReceipt = z.infer<typeof surfaceReceiptSchema>;

/** 固定Git成果物・承認と静的証跡を独立照合する。inventoryは呼び出し側が固定checkoutから抽出して渡す。 */
export const assertSurfaceReceipt = ({
  root,
  policy,
  report,
  baselinePath,
  inventory,
  ledgerRebaselineApproval,
}: {
  root: string;
  policy: GithubEventPolicy;
  report: SurfaceReceipt & { base: string };
  baselinePath: string;
  inventory: Inventory;
  ledgerRebaselineApproval?: string | undefined;
}) => {
  const { head } = policy;
  const { base } = report;
  const read = (revision: string, path: string) =>
    parseArtifact(readRevisionFile(root, revision, path), path);
  const saved = readSurfaceStateAtRevision(root, head);
  if (isNil(saved)) throw new Error('固定HEADにUI不足と移行履歴がありません。');
  const pendingDigest = surfacePendingDigest(saved.pending);
  if (
    pendingDigest !== report.surfacePendingDigest ||
    surfaceMigrationDigest(saved.migration) !== report.surfaceMigrationDigest ||
    saved.migration.observationBaseSha !== report.observationBaseSha ||
    saved.migration.ruleDigest !== SURFACE_RULE_DIGEST
  )
    throw new Error('CI静的証跡と固定HEADのUI不足・移行記録が一致しません。');
  const previous = readSurfaceStateAtRevision(root, base);
  if (isNil(previous))
    throw new Error('CI静的証跡の比較元にUI不足と移行履歴がありません。');
  const addedDiagnostics = checkSurfacePending({
    base: previous,
    head: saved,
    current: saved.pending,
    allowDiagnostics: true,
    isSiteChanged: createSurfaceTargetChangeCheck({
      root,
      base,
      head,
      analysis: inventory.surfaceAnalysis,
    }),
  });
  const previousCore = baselineSchema.parse(read(base, baselinePath));
  const currentCore = baselineSchema.parse(read(head, baselinePath));
  const coreIssues = checkBaseline({
    base: previousCore,
    head: currentCore,
    current: currentCore.items,
  });
  if (coreIssues.some((issue) => !isNewSourceDiagnostic(issue)))
    throw new Error(
      'CI静的証跡の比較元と固定HEADのcore baselineが一致しません。',
    );
  verifyLedgerRebaselineApproval(
    {
      core: coreIssues.map(({ subject }) => subject),
      surface: addedDiagnostics.map(surfacePendingKey),
    },
    ledgerRebaselineApproval,
    addedDiagnostics,
  );
};
