import {
  surfaceMigrationDigest,
  surfacePendingDigest,
} from '../surfaceMigration';
import { surfaceMigrationSchema } from '../surfaceMigrationSchema';
import { SURFACE_RULE_DIGEST } from '../surfaceProjection';

import type { SurfaceGateReceipt } from '../surfaceGate';
import type {
  SurfaceMigration,
  SurfacePending,
  SurfacePendingItem,
} from '../surfaceMigrationSchema';
import type { SurfaceBinding, SurfaceSite } from '../surfaceSchema';

/** 確定済みの移行記録。一度だけの移行の結果なので、内容は検査の規則だけを現在に合わせる。 */
export const surfaceMigrationFixture = (
  overrides: Partial<SurfaceMigration> = {},
) =>
  surfaceMigrationSchema.parse({
    schemaVersion: 1,
    fromVersion: 1,
    toVersion: 2,
    extractorVersion: '2',
    observationBaseSha: 'a'.repeat(40),
    newKinds: ['surface'],
    ruleDigest: SURFACE_RULE_DIGEST,
    oldObservationDigest: 'a'.repeat(64),
    newObservationDigest: 'a'.repeat(64),
    oldPendingDigest: 'a'.repeat(64),
    newPendingDigest: 'a'.repeat(64),
    retiredKeys: [],
    ...overrides,
  });

/** 他のゲートを独立に検査するための、UI不足が空の確定済み移行。 */
export const surfaceLedgerFixture = () => {
  const pending: SurfacePending = { schemaVersion: 1, items: [] };
  const migration = surfaceMigrationFixture({
    oldPendingDigest: surfacePendingDigest(pending),
    newPendingDigest: surfacePendingDigest(pending),
  });
  const receipt: SurfaceGateReceipt = {
    surfacePendingDigest: surfacePendingDigest(pending),
    surfaceMigrationDigest: surfaceMigrationDigest(migration),
    observationBaseSha: migration.observationBaseSha,
    surfaceMigrationOrigin: null,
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
