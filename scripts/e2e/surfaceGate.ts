import { isNil } from 'ramda';

import { baselineSchema, checkBaseline, serializeBaseline } from './baseline';
import { parseArtifact, readArtifact } from './ledgerArtifacts';
import { createSurfaceTargetChangeCheck } from './surfaceLineChanges';
import {
  checkSurfacePending,
  surfaceMigrationDigest,
  surfacePendingDigest,
} from './surfaceMigration';
import {
  assertSurfaceMigrationHistoryAncestry,
  assertSurfaceMigrationHistoryProof,
  SURFACE_MIGRATION_INTRODUCTION,
} from './surfaceMigrationHistory';
import { resolveSurfaceMigrationOrigin } from './surfaceMigrationOrigin';
import { replaySurfaceMigration } from './surfaceMigrationReplay';
import {
  surfaceMigrationSchema,
  surfacePendingSchema,
} from './surfaceMigrationSchema';
import { SURFACE_RULE_DIGEST } from './surfaceProjection';
import { readRevisionFile } from './trustedRevision';
import { prepareVerificationDirectory } from './verificationContext';

import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';

import type { PendingBaseline } from './baseline';
import type { Inventory } from './inventorySchema';
import type { createFixedSurfaceLineChanges } from './surfaceLineChanges';
import type { SavedSurfaceState } from './surfaceMigration';
import type { SurfaceMigrationHistoryProof } from './surfaceMigrationHistory';
import type {
  SurfaceMigrationOrigin,
  SurfaceMigrationRevisions,
  SurfaceV1Artifacts,
} from './surfaceMigrationOrigin';
import type { SurfacePending } from './surfaceMigrationSchema';

export const SURFACE_ARTIFACTS = {
  pending: 'e2e/ledger/surface-pending.json',
  migration: 'e2e/ledger/surface-migration.json',
} as const;

type SurfaceState = {
  inventory: Inventory;
  baseline: PendingBaseline;
  surfacePending: SurfacePending;
  surfaceChanges?: ReturnType<typeof createFixedSurfaceLineChanges>;
};

type SurfaceGateInput = {
  root: string;
  state: SurfaceState;
  revisions: SurfaceMigrationRevisions;
  artifacts: SurfaceV1Artifacts;
  bootstrapApproval?: string;
  directory?: string;
  signal?: AbortSignal;
};

export const parseSurfaceArtifacts = (
  read: (file: string) => string | undefined,
): SavedSurfaceState => ({
  pending: surfacePendingSchema.parse(
    parseArtifact(read(SURFACE_ARTIFACTS.pending), SURFACE_ARTIFACTS.pending),
  ),
  migration: surfaceMigrationSchema.parse(
    parseArtifact(
      read(SURFACE_ARTIFACTS.migration),
      SURFACE_ARTIFACTS.migration,
    ),
  ),
});

/** 固定revision上のUI不足と移行履歴を読み、片方だけの欠落は拒否する。 */
export const readSurfaceStateAtRevision = (root: string, revision: string) => {
  const pending = readRevisionFile(root, revision, SURFACE_ARTIFACTS.pending);
  const migration = readRevisionFile(
    root,
    revision,
    SURFACE_ARTIFACTS.migration,
  );
  if (isNil(pending) && isNil(migration)) return null;
  return parseSurfaceArtifacts((path) =>
    path === SURFACE_ARTIFACTS.pending ? pending : migration,
  );
};

/** 導入時の保存物を、現行HEADにつながる固定履歴から読む。 */
export const readSurfaceMigrationHistoryAtRevision = (
  root: string,
  head: string,
  baselinePath: string,
) => {
  assertSurfaceMigrationHistoryAncestry(root, head);
  const introduced = readSurfaceStateAtRevision(
    root,
    SURFACE_MIGRATION_INTRODUCTION,
  );
  if (isNil(introduced))
    throw new Error('固定導入コミットにUI初期移行成果物がありません。');
  const baseline = baselineSchema.parse(
    parseArtifact(
      readRevisionFile(root, SURFACE_MIGRATION_INTRODUCTION, baselinePath),
      baselinePath,
    ),
  );
  return { introduced, baseline };
};

const migrationReceipt = (
  saved: SavedSurfaceState,
  origin: SurfaceMigrationOrigin | null,
  surfaceMigrationHistory?: SurfaceMigrationHistoryProof,
) => ({
  surfacePendingDigest: surfacePendingDigest(saved.pending),
  surfaceMigrationDigest: surfaceMigrationDigest(saved.migration),
  observationBaseSha: saved.migration.observationBaseSha,
  surfaceMigrationOrigin: origin,
  ...(isNil(surfaceMigrationHistory) ? {} : { surfaceMigrationHistory }),
});

const resolveMigrationOrigin = (input: SurfaceGateInput) =>
  resolveSurfaceMigrationOrigin({
    ...input,
    coreBaselineDigest: createHash('sha256')
      .update(serializeBaseline(input.state.baseline))
      .digest('hex'),
  });

const historyDirectory = (input: SurfaceGateInput) =>
  input.directory ??
  join(
    prepareVerificationDirectory(input.root, randomBytes(6).toString('hex')),
    'surface-history',
  );

const assertInitialCoreBaseline = (
  base: PendingBaseline,
  head: PendingBaseline,
  current: PendingBaseline,
) => {
  const issues = checkBaseline({ base, head, current: current.items });
  if (issues.length)
    throw new Error(
      `UI初期移行のcore baselineが一致しません: ${JSON.stringify(issues)}`,
    );
};

const checkHistoricalMigration = async (
  input: SurfaceGateInput,
  origin: SurfaceMigrationOrigin,
) => {
  const { root, revisions, artifacts, state, signal } = input;
  const { introduced, baseline } = readSurfaceMigrationHistoryAtRevision(
    root,
    revisions.head,
    artifacts.baseline,
  );
  const oldCore = baselineSchema.parse(
    parseArtifact(
      readRevisionFile(root, origin.observationBaseSha, artifacts.baseline),
      artifacts.baseline,
    ),
  );
  const currentCore = baselineSchema.parse(
    parseArtifact(readArtifact(root, artifacts.baseline), artifacts.baseline),
  );
  assertInitialCoreBaseline(oldCore, currentCore, state.baseline);

  const saved = parseSurfaceArtifacts((path) => readArtifact(root, path));
  checkSurfacePending({
    base: introduced,
    head: saved,
    current: state.surfacePending,
  });
  const proof = assertSurfaceMigrationHistoryProof(
    await replaySurfaceMigration({
      root,
      directory: historyDirectory(input),
      ...(isNil(signal) ? {} : { signal }),
    }),
    introduced,
    baseline,
  );
  return migrationReceipt(saved, origin, proof);
};

/** 静的検査のUI証跡と、承認の照合に必要な追加診断を返す。 */
export const checkSurfaceState = async (input: SurfaceGateInput) => {
  const { root, revisions, state } = input;
  const base = readSurfaceStateAtRevision(root, revisions.base);
  if (isNil(base))
    return {
      receipt: await checkHistoricalMigration(
        input,
        resolveMigrationOrigin(input),
      ),
      addedDiagnostics: [],
    };
  if (base.migration.ruleDigest !== SURFACE_RULE_DIGEST)
    throw new Error('移行時に固定したUI必須化の規則が変わっています。');
  const saved = parseSurfaceArtifacts((path) => readArtifact(root, path));
  const addedDiagnostics = checkSurfacePending({
    base,
    head: saved,
    current: state.surfacePending,
    isSiteChanged: createSurfaceTargetChangeCheck({
      root,
      base: revisions.base,
      head: isNil(revisions.eventPolicy) ? undefined : revisions.head,
      analysis: state.inventory.surfaceAnalysis,
      surfaceChanges: state.surfaceChanges,
    }),
    allowDiagnostics: true,
  });
  return { receipt: migrationReceipt(saved, null), addedDiagnostics };
};

type SurfaceGateReceipt = ReturnType<typeof migrationReceipt>;
export type { SurfaceGateReceipt };
