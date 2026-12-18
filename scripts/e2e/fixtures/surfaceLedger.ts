import {
  buildSurfaceMigrationRecord,
  surfaceMigrationDigest,
  surfacePendingDigest,
} from '../surfaceMigration';
import { SURFACE_RULE_DIGEST } from '../surfaceProjection';

import type { SurfaceGateReceipt } from '../surfaceGate';
import type {
  SurfacePending,
  SurfacePendingItem,
} from '../surfaceMigrationSchema';
import type { SurfaceBinding, SurfaceSite } from '../surfaceSchema';

/** 他のゲートを独立に検査するための、UI不足が空の確定済み移行。 */
export const surfaceLedgerFixture = () => {
  const pending: SurfacePending = { schemaVersion: 1, items: [] };
  const observation = { observationDigest: 'a'.repeat(64), pending };
  const migration = buildSurfaceMigrationRecord({
    observationBaseSha: 'a'.repeat(40),
    ruleDigest: SURFACE_RULE_DIGEST,
    old: observation,
    current: observation,
  });
  const receipt: SurfaceGateReceipt = {
    surfacePendingDigest: surfacePendingDigest(pending),
    surfaceMigrationDigest: surfaceMigrationDigest(migration),
    observationBaseSha: migration.observationBaseSha,
    surfaceMigrationOrigin: null,
    surfaceMigrationSnapshotDigest: null,
  };
  return { pending, migration, receipt };
};

/** 行範囲を持つ操作と、その契約不足のfixture。 */
export const surfaceDeficiencyFixture = () => {
  const file = 'src/app/page.tsx';
  const entry = { kind: 'product', id: `page:${file}` } as const;
  const site: SurfaceSite = {
    id: 'surface-site:fixture',
    kind: 'interaction',
    event: 'click',
    ownerId: entry.id,
    locator: ['button'],
    tag: 'button',
    source: { file, line: 3, column: 3, startLine: 2, endLine: 5 },
  };
  const binding: SurfaceBinding = {
    id: `surface:${'b'.repeat(64)}`,
    entry,
    siteId: site.id,
    mountSiteIds: [],
    branches: [{ role: 'handler', flow: [], resolution: { kind: 'local' } }],
    bindingDigest: 'c'.repeat(64),
  };
  const deficiency = {
    category: 'deficiency',
    deficiency: {
      target: binding.id,
      aspect: 'contract',
      layer: null,
      caseId: null,
      variant: null,
      actorBindings: null,
      profile: null,
      project: null,
      runtime: null,
    },
  } satisfies SurfacePendingItem;
  const pending: SurfacePending = { schemaVersion: 1, items: [deficiency] };
  return { site, binding, deficiency, pending };
};
