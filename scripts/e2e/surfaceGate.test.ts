import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  surfaceDeficiencyFixture,
  surfaceMigrationFixture,
} from './fixtures/surfaceLedger';
import { gitRead } from './gitObjects';
import { inventorySchema } from './inventorySchema';
import { readArtifact } from './ledgerArtifacts';
import { checkSurfaceState, SURFACE_ARTIFACTS } from './surfaceGate';
import { surfacePendingDigest } from './surfaceMigration';
import { buildSurfacePending } from './surfacePending';
import { readRevisionFile } from './trustedRevision';

import type { SavedSurfaceState } from './surfaceMigration';

vi.mock('./gitObjects', async (original) => ({
  ...(await original<typeof import('./gitObjects')>()),
  gitRead: vi.fn(),
}));
vi.mock('./ledgerArtifacts', async (original) => ({
  ...(await original<typeof import('./ledgerArtifacts')>()),
  readArtifact: vi.fn(),
}));
vi.mock('./trustedRevision', async (original) => ({
  ...(await original<typeof import('./trustedRevision')>()),
  readRevisionFile: vi.fn(),
}));

const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
const digest = 'a'.repeat(64);
const root = '/fixture';
const revisions = { base, head };
const source = { file: 'src/app/page.tsx', line: 1, column: 1 };
const inventory = inventorySchema.parse({
  schemaVersion: 2,
  extractorVersion: '2',
  source: { fingerprint: digest, files: [] },
  nodes: [{ id: 'page:src/app/page.tsx', kind: 'page', source, slots: [] }],
  edges: [],
  diagnostics: [],
  surfaceAnalysis: {
    sites: [],
    bindings: [],
    storyReferences: [],
    diagnostics: [
      {
        code: 'UNRESOLVED_SURFACE_RENDER',
        message: '未知の描画',
        source,
        anchor: {
          ownerId: 'page:src/app/page.tsx',
          syntaxHash: digest,
          occurrence: 0,
        },
        entry: { kind: 'product', id: 'page:src/app/page.tsx' },
        mountSiteIds: [],
      },
    ],
  },
});
const input = {
  root,
  revisions,
  state: {
    inventory,
    surfacePending: buildSurfacePending(inventory, []),
  },
};
const workingArtifacts = new Map<string, string>();
const historicalArtifacts = new Map<string, string>();
/** 移行時に保存した UI 不足と記録。 */
const migrated = (): SavedSurfaceState => ({
  pending: input.state.surfacePending,
  migration: surfaceMigrationFixture({
    observationBaseSha: base,
    newPendingDigest: surfacePendingDigest(input.state.surfacePending),
  }),
});
const save = (saved: SavedSurfaceState, files: Map<string, string>) => {
  files.set(SURFACE_ARTIFACTS.pending, JSON.stringify(saved.pending));
  files.set(SURFACE_ARTIFACTS.migration, JSON.stringify(saved.migration));
};

beforeEach(() => {
  vi.resetAllMocks();
  workingArtifacts.clear();
  historicalArtifacts.clear();
  vi.mocked(readRevisionFile).mockImplementation((_root, _revision, path) =>
    historicalArtifacts.get(path),
  );
  vi.mocked(gitRead).mockReturnValue(Buffer.alloc(0));
  vi.mocked(readArtifact).mockImplementation((_root, path) =>
    workingArtifacts.get(path),
  );
});

describe('UI移行後の静的接続', () => {
  it('抽出時に固定した行差分で新しい契約待ちを承認候補にする', async () => {
    const { site, binding, pending } = surfaceDeficiencyFixture();
    const saved = migrated();
    save(
      { ...saved, pending: { schemaVersion: 1, items: [] } },
      historicalArtifacts,
    );
    save({ ...saved, pending }, workingArtifacts);
    const current = structuredClone(inventory);
    current.surfaceAnalysis.sites.push(site);
    current.surfaceAnalysis.bindings.push(binding);
    const isSiteChanged = vi.fn(() => false);
    await expect(
      checkSurfaceState({
        ...input,
        state: {
          ...input.state,
          inventory: current,
          surfacePending: pending,
          surfaceChanges: {
            base,
            revision: head,
            fingerprint: digest,
            assertUnchanged: vi.fn(),
            isSiteChanged,
          },
        },
      }),
    ).resolves.toMatchObject({ addedDiagnostics: pending.items });
    expect(isSiteChanged).toHaveBeenCalledWith(site);
    expect(gitRead).not.toHaveBeenCalled();
  });

  it('通常更新は比較元の目録と履歴の再生を要さず、履歴と現在不足を照合する', async () => {
    const saved = migrated();
    save(saved, historicalArtifacts);
    const resolved = { schemaVersion: 1 as const, items: [] };
    save({ ...saved, pending: resolved }, workingArtifacts);
    const changed = {
      ...input,
      state: { ...input.state, surfacePending: resolved },
    };
    await expect(checkSurfaceState(changed)).resolves.toMatchObject({
      receipt: { observationBaseSha: base },
      addedDiagnostics: [],
    });
    save({ ...saved, pending: resolved }, historicalArtifacts);
    save(saved, workingArtifacts);
    const result = await checkSurfaceState(input);
    expect(result.addedDiagnostics).toEqual(saved.pending.items);
    expect(result.addedDiagnostics).toHaveLength(1);
    expect(result.receipt).not.toHaveProperty('addedDiagnostics');
  });

  it('比較元にUI不足と移行記録が無ければ止める', async () => {
    save(migrated(), workingArtifacts);
    await expect(checkSurfaceState(input)).rejects.toThrow(
      '比較元にUI不足と移行履歴がありません',
    );
  });

  it('base側の移行記録が欠けるか固定規則が変われば初回として再作成しない', async () => {
    const saved = migrated();
    save(saved, historicalArtifacts);
    save(saved, workingArtifacts);
    historicalArtifacts.delete(SURFACE_ARTIFACTS.migration);
    await expect(checkSurfaceState(input)).rejects.toThrow(
      SURFACE_ARTIFACTS.migration,
    );
    save(
      {
        ...saved,
        migration: { ...saved.migration, ruleDigest: '0'.repeat(64) },
      },
      historicalArtifacts,
    );
    await expect(checkSurfaceState(input)).rejects.toThrow('必須化の規則');
  });
});
