import { isNil } from 'ramda';

import { parseArtifact, readArtifact } from './ledgerArtifacts';
import { createSurfaceTargetChangeCheck } from './surfaceLineChanges';
import {
  checkSurfacePending,
  surfaceMigrationDigest,
  surfacePendingDigest,
} from './surfaceMigration';
import {
  surfaceMigrationSchema,
  surfacePendingSchema,
} from './surfaceMigrationSchema';
import { SURFACE_RULE_DIGEST } from './surfaceProjection';
import { readRevisionFile } from './trustedRevision';

import type { GithubEventPolicy } from './githubEventSchema';
import type { Inventory } from './inventorySchema';
import type { createFixedSurfaceLineChanges } from './surfaceLineChanges';
import type { SavedSurfaceState } from './surfaceMigration';
import type { SurfacePending } from './surfaceMigrationSchema';

export const SURFACE_ARTIFACTS = {
  pending: 'e2e/ledger/surface-pending.json',
  migration: 'e2e/ledger/surface-migration.json',
} as const;

type SurfaceGateRevisions = {
  base: string;
  head: string;
  eventPolicy?: GithubEventPolicy;
};

type SurfaceState = {
  inventory: Inventory;
  surfacePending: SurfacePending;
  surfaceChanges?: ReturnType<typeof createFixedSurfaceLineChanges>;
};

type SurfaceGateInput = {
  root: string;
  state: SurfaceState;
  revisions: SurfaceGateRevisions;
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

const migrationReceipt = (saved: SavedSurfaceState) => ({
  surfacePendingDigest: surfacePendingDigest(saved.pending),
  surfaceMigrationDigest: surfaceMigrationDigest(saved.migration),
  observationBaseSha: saved.migration.observationBaseSha,
});

/** 静的検査のUI証跡と、承認の照合に必要な追加診断を返す。 */
export const checkSurfaceState = async (input: SurfaceGateInput) => {
  const { root, revisions, state } = input;
  const base = readSurfaceStateAtRevision(root, revisions.base);
  if (isNil(base))
    throw new Error(
      `比較元にUI不足と移行履歴がありません（${revisions.base}: ${SURFACE_ARTIFACTS.pending}, ${SURFACE_ARTIFACTS.migration}）。比較元には台帳を含むコミットを指定してください`,
    );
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
  return { receipt: migrationReceipt(saved), addedDiagnostics };
};

type SurfaceGateReceipt = ReturnType<typeof migrationReceipt>;
export type { SurfaceGateReceipt };
