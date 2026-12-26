import { beforeEach, describe, expect, it, vi } from 'vitest';

import { baselineSchema, pendingKey } from './baseline';
import { inventoryFixture } from './fixtures/selection';
import {
  surfaceDeficiencyFixture,
  surfaceLedgerFixture,
} from './fixtures/surfaceLedger';
import { gitRead } from './gitObjects';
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
import { assertSurfaceReceipt } from './surfaceReceipt';
import { readRevisionFile } from './trustedRevision';

import type { GithubEventPolicy } from './githubEventSchema';
import type { SavedSurfaceState } from './surfaceMigration';

vi.mock('./gitObjects', async (original) => ({
  ...(await original<typeof import('./gitObjects')>()),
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
const baselinePath = 'e2e/ledger/pending-baseline.json';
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
const report = { ...fixture.receipt, base };
const input = { root, policy, baselinePath, inventory, report };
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
  put(head, baselinePath, baseline);
  vi.mocked(readRevisionFile).mockImplementation((_root, revision, path) =>
    files.get(`${revision}:${path}`),
  );
  vi.mocked(gitRead).mockReturnValue(Buffer.alloc(0));
});

describe('移行済みbaseのCI静的証跡', () => {
  it('比較元とHEADのUI不足・移行記録を照合し、比較元に無ければ拒否する', () => {
    put(base, baselinePath, baseline);
    expect(() => assertSurfaceReceipt(input)).toThrow(
      '比較元にUI不足と移行履歴がありません',
    );
    save(base, fixture);
    expect(() => assertSurfaceReceipt(input)).not.toThrow();
  });

  it('比較元とHEADのcore・UIの追加診断を1つの承認で照合する', () => {
    save(base, fixture);
    put(base, baselinePath, baseline);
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
    put(head, baselinePath, currentCore);
    save(head, { ...fixture, pending: pendingWithDiagnostic });
    const changed = {
      ...input,
      report: {
        ...report,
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
    put(base, baselinePath, baseline);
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
