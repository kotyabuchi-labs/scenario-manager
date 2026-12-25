import { beforeEach, describe, expect, it, vi } from 'vitest';

import { baselineDigest, baselineSchema, pendingKey } from './baseline';
import { inventoryFixture } from './fixtures/selection';
import {
  surfaceDeficiencyFixture,
  surfaceLedgerFixture,
} from './fixtures/surfaceLedger';
import { assertGitCommit, gitRead } from './gitObjects';
import {
  LedgerRebaselineApprovalError,
  pendingAdditionsDigest,
} from './ledgerRebaseline';
import { SURFACE_ARTIFACTS } from './surfaceGate';
import {
  surfaceMigrationDigest,
  surfacePendingDigest,
  surfacePendingKey,
} from './surfaceMigration';
import { SURFACE_MIGRATION_INTRODUCTION } from './surfaceMigrationHistory';
import { SURFACE_MIGRATION_V1_ORIGIN } from './surfaceMigrationOrigin';
import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';
import { assertSurfaceReceipt, surfaceReceiptSchema } from './surfaceReceipt';
import { readRevisionFile } from './trustedRevision';

import type { GithubEventPolicy } from './githubEventSchema';
import type { SavedSurfaceState } from './surfaceMigration';
import type { SurfaceMigrationHistoryProof } from './surfaceMigrationHistory';

vi.mock('./gitObjects', async (original) => ({
  ...(await original<typeof import('./gitObjects')>()),
  assertGitCommit: vi.fn(),
  gitRead: vi.fn(),
}));
vi.mock('./trustedRevision', async (original) => ({
  ...(await original<typeof import('./trustedRevision')>()),
  readRevisionFile: vi.fn(),
}));

const root = '/fixture';
const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
const digest = 'a'.repeat(64);
const policy = {
  schemaVersion: 1,
  event: 'pull_request',
  repository: 'example/repo',
  eventRef: 'refs/pull/42/merge',
  head,
  staticBase: { kind: 'comparison', sha: base },
  impactBase: 'c'.repeat(40),
  execution: 'direct-plus-smoke',
} as const satisfies GithubEventPolicy;
const artifacts = {
  inventory: 'e2e/ledger/inventory.generated.json',
  baseline: 'e2e/ledger/pending-baseline.json',
  legacy: 'e2e/ledger/legacy-tests.generated.json',
};
const fixture = surfaceLedgerFixture();
const inventory = inventoryFixture();
const baseline = baselineSchema.parse({ schemaVersion: 1, items: [] });
const files = new Map<string, string>();
const put = (revision: string, path: string, data: unknown) =>
  files.set(`${revision}:${path}`, JSON.stringify(data));
const save = (revision: string, saved: SavedSurfaceState) => {
  put(revision, SURFACE_ARTIFACTS.pending, saved.pending);
  put(revision, SURFACE_ARTIFACTS.migration, saved.migration);
};
const report = {
  ...fixture.receipt,
  base,
  baselineDigest: baselineDigest(baseline),
};
const input = { root, policy, artifacts, inventory, report };
const pendingWithDiagnostic: SavedSurfaceState['pending'] = {
  schemaVersion: 1,
  items: [
    {
      category: 'render-diagnostic',
      entry: { kind: 'product', id: 'page:src/app/page.tsx' },
      code: 'SURFACE_UNRESOLVED_RENDER_VALUE',
      mountSiteIds: [],
      anchor: { ownerId: 'function:render', syntaxHash: digest, occurrence: 0 },
    },
  ],
};
const surfaceKeys = pendingWithDiagnostic.items.map(surfacePendingKey);

beforeEach(() => {
  vi.resetAllMocks();
  files.clear();
  save(head, fixture);
  put(head, artifacts.baseline, baseline);
  vi.mocked(readRevisionFile).mockImplementation((_root, revision, path) =>
    files.get(`${revision}:${path}`),
  );
  vi.mocked(assertGitCommit).mockImplementation((_root, revision) => revision);
  vi.mocked(gitRead).mockReturnValue(Buffer.alloc(0));
});

describe('移行済みbaseのCI静的証跡', () => {
  it('目録の保存が無い固定HEADと履歴を照合し、初期移行の証跡を受け付けない', () => {
    save(base, fixture);
    put(base, artifacts.baseline, baseline);
    expect(() => assertSurfaceReceipt(input)).not.toThrow();
    expect(() =>
      assertSurfaceReceipt({
        ...input,
        report: {
          ...report,
          surfaceMigrationHistory: {
            schemaVersion: 1,
            observationBaseSha: SURFACE_MIGRATION_V1_ORIGIN,
            introductionSha: SURFACE_MIGRATION_INTRODUCTION,
            snapshotDigest: digest,
            baselineDigest: digest,
            surfaceMigrationDigest: digest,
            surfacePendingDigest: digest,
          },
        },
      }),
    ).toThrow('初期移行として');
  });

  it('比較元とHEADのcore・UIの追加診断を1つの承認で照合する', () => {
    save(base, fixture);
    put(base, artifacts.baseline, baseline);
    const currentCore = baselineSchema.parse({
      schemaVersion: 1,
      items: [
        {
          category: 'source-diagnostic',
          code: 'UNRESOLVED_CALL',
          anchor: {
            ownerId: 'function:render',
            syntaxHash: digest,
            occurrence: 0,
          },
        },
      ],
    });
    put(head, artifacts.baseline, currentCore);
    save(head, { ...fixture, pending: pendingWithDiagnostic });
    const changed = {
      ...input,
      report: {
        ...report,
        baselineDigest: baselineDigest(currentCore),
        surfacePendingDigest: surfacePendingDigest(pendingWithDiagnostic),
      },
    };
    const approval = (core: string[]) =>
      JSON.stringify([
        { digest: pendingAdditionsDigest({ core, surface: surfaceKeys }) },
      ]);

    expect(() => assertSurfaceReceipt(changed)).toThrow(
      LedgerRebaselineApprovalError,
    );
    expect(() =>
      assertSurfaceReceipt({
        ...changed,
        ledgerRebaselineApproval: approval([]),
      }),
    ).toThrow(expect.objectContaining({ reason: 'unmatched' }));
    expect(() =>
      assertSurfaceReceipt({
        ...changed,
        ledgerRebaselineApproval: approval(currentCore.items.map(pendingKey)),
      }),
    ).not.toThrow();
  });

  it('承認済み契約待ちも固定コミットのsite行差分を再照合する', () => {
    const { site, binding, pending } = surfaceDeficiencyFixture();
    save(base, fixture);
    put(base, artifacts.baseline, baseline);
    const current = inventoryFixture();
    current.nodes.push({
      id: binding.entry.id,
      kind: 'page',
      source: { file: site.source.file, line: 1, column: 1 },
      slots: [],
    });
    current.surfaceAnalysis.sites.push(site);
    current.surfaceAnalysis.bindings.push(binding);
    save(head, { ...fixture, pending });
    const changed = {
      ...input,
      inventory: current,
      report: {
        ...report,
        surfacePendingDigest: surfacePendingDigest(pending),
      },
      ledgerRebaselineApproval: JSON.stringify([
        {
          digest: pendingAdditionsDigest({
            core: [],
            surface: pending.items.map(surfacePendingKey),
          }),
        },
      ]),
    };
    let patch = '';
    vi.mocked(gitRead).mockImplementation((_root, args) =>
      Buffer.from(args[0] === 'ls-tree' ? `${site.source.file}\0` : patch),
    );
    expect(() => assertSurfaceReceipt(changed)).not.toThrow();
    patch = [
      `:100644 100644 1234567 2345678 M\0${site.source.file}\0\0`,
      `diff --git a/${site.source.file} b/${site.source.file}\n`,
      '@@ -4 +4 @@\n-旧\n+新\n',
    ].join('');
    expect(() => assertSurfaceReceipt(changed)).toThrow(
      '行が変わった新しい契約不足',
    );
    expect(gitRead).toHaveBeenCalledWith(
      root,
      expect.arrayContaining(['diff', '-U0', base, head]),
    );
  });

  it.each([
    'surfacePendingDigest',
    'surfaceMigrationDigest',
    'observationBaseSha',
  ] as const)('%sだけを取り違えた成果物を拒否する', (field) => {
    save(base, fixture);
    expect(() =>
      assertSurfaceReceipt({
        ...input,
        report: { ...report, [field]: '0'.repeat(64) },
      }),
    ).toThrow('固定HEAD');
  });

  it('報告とHEADのdigestが合っても、移行履歴改変や比較元の片側欠落を拒否する', () => {
    save(base, fixture);
    const migration = {
      ...fixture.migration,
      newObservationDigest: '0'.repeat(64),
    };
    save(head, { ...fixture, migration });
    const changed = {
      ...report,
      surfaceMigrationDigest: surfaceMigrationDigest(migration),
    };
    expect(() => assertSurfaceReceipt({ ...input, report: changed })).toThrow(
      '移行記録は変更できません',
    );
    files.delete(`${base}:${SURFACE_ARTIFACTS.migration}`);
    expect(() => assertSurfaceReceipt({ ...input, report: changed })).toThrow(
      SURFACE_ARTIFACTS.migration,
    );
  });
});

describe('初期移行のCI静的証跡', () => {
  const historical = () => {
    const migration = {
      ...fixture.migration,
      observationBaseSha: SURFACE_MIGRATION_V1_ORIGIN,
      newPendingDigest: surfacePendingDigest(fixture.pending),
    };
    put(SURFACE_MIGRATION_V1_ORIGIN, artifacts.inventory, {
      schemaVersion: 1,
      extractorVersion: '1',
      source: inventory.source,
      nodes: inventory.nodes,
      edges: inventory.edges,
      diagnostics: inventory.diagnostics,
    });
    put(SURFACE_MIGRATION_V1_ORIGIN, artifacts.baseline, baseline);
    put(SURFACE_MIGRATION_V1_ORIGIN, artifacts.legacy, {
      schemaVersion: 1,
      tests: [],
      setups: [],
      groups: [],
      registered: [],
    });
    save(SURFACE_MIGRATION_INTRODUCTION, { ...fixture, migration });
    put(SURFACE_MIGRATION_INTRODUCTION, artifacts.baseline, baseline);
    const pending = { schemaVersion: 1 as const, items: [] };
    save(head, { pending, migration });
    const historicalReport = {
      ...report,
      observationBaseSha: SURFACE_MIGRATION_V1_ORIGIN,
      surfacePendingDigest: surfacePendingDigest(pending),
      surfaceMigrationDigest: surfaceMigrationDigest(migration),
      surfaceMigrationOrigin: {
        kind: 'approved-bootstrap-origin' as const,
        staticBaseSha: base,
        observationBaseSha: SURFACE_MIGRATION_V1_ORIGIN,
      },
      surfaceMigrationHistory: {
        schemaVersion: 1,
        observationBaseSha: SURFACE_MIGRATION_V1_ORIGIN,
        introductionSha: SURFACE_MIGRATION_INTRODUCTION,
        snapshotDigest: digest,
        baselineDigest: report.baselineDigest,
        surfaceMigrationDigest: surfaceMigrationDigest(migration),
        surfacePendingDigest: surfacePendingDigest(fixture.pending),
      } satisfies SurfaceMigrationHistoryProof,
    };
    return { report: historicalReport, migration };
  };

  it('台帳未導入のPRは外部承認・固定祖先・導入時の成果物を独立照合する', () => {
    const { report } = historical();
    const approved = {
      ...input,
      report,
      bootstrapApproval: JSON.stringify({
        base,
        head,
        digest: report.baselineDigest,
      }),
    };
    expect(() => assertSurfaceReceipt({ ...input, report })).toThrow(
      '外部承認',
    );
    expect(() => assertSurfaceReceipt(approved)).not.toThrow();
    expect(gitRead).toHaveBeenCalledWith(root, [
      'merge-base',
      '--is-ancestor',
      SURFACE_MIGRATION_V1_ORIGIN,
      SURFACE_MIGRATION_INTRODUCTION,
    ]);
    expect(gitRead).toHaveBeenCalledWith(root, [
      'merge-base',
      '--is-ancestor',
      SURFACE_MIGRATION_INTRODUCTION,
      head,
    ]);
  });

  it('固定HEADのcore不足が旧core baselineを超えれば拒否する', () => {
    const { report } = historical();
    put(head, artifacts.baseline, {
      schemaVersion: 1,
      items: [
        {
          category: 'source-diagnostic',
          code: 'UNRESOLVED_CALL',
          anchor: {
            ownerId: 'function:render',
            syntaxHash: digest,
            occurrence: 0,
          },
        },
      ],
    });
    expect(() =>
      assertSurfaceReceipt({
        ...input,
        report,
        bootstrapApproval: JSON.stringify({
          base,
          head,
          digest: report.baselineDigest,
        }),
      }),
    ).toThrow('旧core baseline');
  });

  it('承認済みの初期移行の証跡でも固定導入後の診断を追加できない', () => {
    const { report, migration } = historical();
    save(head, { pending: pendingWithDiagnostic, migration });
    expect(() =>
      assertSurfaceReceipt({
        ...input,
        report: {
          ...report,
          surfacePendingDigest: surfacePendingDigest(pendingWithDiagnostic),
        },
        bootstrapApproval: JSON.stringify({
          base,
          head,
          digest: report.baselineDigest,
        }),
        ledgerRebaselineApproval: JSON.stringify([
          {
            digest: pendingAdditionsDigest({ core: [], surface: surfaceKeys }),
          },
        ]),
      }),
    ).toThrow(SurfacePendingSubsetError);
  });

  it('履歴証跡の欠落・digest改変・固定導入祖先の欠落を拒否する', () => {
    const { report } = historical();
    const approved = {
      ...input,
      bootstrapApproval: JSON.stringify({
        base,
        head,
        digest: report.baselineDigest,
      }),
    };
    const { surfaceMigrationHistory, ...missing } = report;
    expect(() =>
      assertSurfaceReceipt({ ...approved, report: missing }),
    ).toThrow('履歴証跡');
    expect(() =>
      assertSurfaceReceipt({
        ...approved,
        report: {
          ...report,
          surfaceMigrationHistory: {
            ...surfaceMigrationHistory,
            surfacePendingDigest: '0'.repeat(64),
          },
        },
      }),
    ).toThrow('固定導入');
    vi.mocked(gitRead).mockImplementation((_root, args) => {
      if (args[2] === SURFACE_MIGRATION_INTRODUCTION)
        throw new Error('祖先なし');
      return Buffer.alloc(0);
    });
    expect(() => assertSurfaceReceipt({ ...approved, report })).toThrow(
      '祖先なし',
    );
  });

  it('証跡の初期移行フィールドを省略できない', () => {
    const { surfaceMigrationOrigin, ...missing } = fixture.receipt;
    expect(surfaceMigrationOrigin).toBeNull();
    expect(surfaceReceiptSchema.safeParse(missing).success).toBe(false);
  });
});
