import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pendingKey, serializeBaseline } from './baseline';
import { CRITERIA_PENDING_DIR, criteriaPendingPath } from './criteriaCoverage';
import { captureInputs } from './fingerprint';
import { emptyCommonSources } from './fixtures/commonCriteria';
import {
  behaviorRequirementsFixture,
  criterionFixture,
  emptyCriteriaState,
  REQUIREMENTS_FILE_FIXTURE,
} from './fixtures/criteria';
import { surfaceDeficiencyFixture } from './fixtures/surfaceLedger';
import { assertGitCommit, resolveGitCommit } from './gitObjects';
import { captureGitSnapshot, readSnapshotFile } from './gitSnapshot';
import { INVENTORY_OUTPUT, serializeInventory } from './inventory';
import { inventorySchema } from './inventorySchema';
import {
  listArtifacts,
  parseArtifact,
  readArtifact,
  removeArtifact,
  writeArtifact,
} from './ledgerArtifacts';
import { pendingAdditionsDigest } from './ledgerRebaseline';
import { refreshLedger } from './ledgerRefresh';
import { buildSnapshotInventories } from './snapshotInventory';
import { ARTIFACTS, collectStaticState } from './staticGate';
import { SURFACE_ARTIFACTS } from './surfaceGate';
import {
  buildSurfaceMigrationRecord,
  serializeSurfacePending,
  surfacePendingKey,
} from './surfaceMigration';
import {
  buildSurfacePending,
  surfaceObservationDigest,
} from './surfacePending';
import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';
import { SURFACE_RULE_DIGEST } from './surfaceProjection';
import {
  readRevisionDirectoryNames,
  readRevisionFile,
  readRevisionLedger,
} from './trustedRevision';
import { prepareVerificationDirectory } from './verificationContext';

import { createHash } from 'node:crypto';

import type { PendingBaseline } from './baseline';
import type { InputFingerprint } from './fingerprint';
import type { GitSnapshotCapture } from './gitSnapshot';
import type { StaticState } from './staticGate';

vi.mock('./fingerprint', async (original) => ({
  ...(await original<typeof import('./fingerprint')>()),
  captureInputs: vi.fn(),
}));
vi.mock('./gitObjects', async (original) => ({
  ...(await original<typeof import('./gitObjects')>()),
  assertGitCommit: vi.fn(),
  resolveGitCommit: vi.fn(),
}));
vi.mock('./gitSnapshot', async (original) => ({
  ...(await original<typeof import('./gitSnapshot')>()),
  captureGitSnapshot: vi.fn(),
  readSnapshotFile: vi.fn(),
}));
vi.mock('./ledgerArtifacts', async (original) => ({
  ...(await original<typeof import('./ledgerArtifacts')>()),
  listArtifacts: vi.fn(),
  readArtifact: vi.fn(),
  removeArtifact: vi.fn(),
  writeArtifact: vi.fn(),
}));
vi.mock('./snapshotInventory', () => ({ buildSnapshotInventories: vi.fn() }));
vi.mock('./staticGate', async (original) => ({
  ...(await original<typeof import('./staticGate')>()),
  collectStaticState: vi.fn(),
}));
vi.mock('./trustedRevision', async (original) => ({
  ...(await original<typeof import('./trustedRevision')>()),
  readRevisionDirectoryNames: vi.fn(),
  readRevisionFile: vi.fn(),
  readRevisionLedger: vi.fn(),
}));
vi.mock('./verificationContext', async (original) => ({
  ...(await original<typeof import('./verificationContext')>()),
  prepareVerificationDirectory: vi.fn(),
}));

const ROOT = '/ledger-writer-fixture';
const BASE = 'a'.repeat(40);
const HEAD = 'b'.repeat(40);
const BASE_REF = 'review/base';
const SOURCE = { file: 'src/app/page.tsx', line: 1, column: 1 };
const PAGE = 'page:src/app/page.tsx';
const DIGEST = 'a'.repeat(64);
const CRITERIA_PENDING_FILE = criteriaPendingPath('sample');
const CORE_BASELINE: PendingBaseline = { schemaVersion: 1, items: [] };
const LEGACY = {
  schemaVersion: 1 as const,
  tests: [],
  registered: [],
  setups: [],
  groups: [],
};
const ARTIFACT_FILES = new Map<string, string>();
const HEAD_FILES = new Map<string, string>();
const BASE_FILES = new Map<string, string>();
const SAVED = new Map<string, string>();

const namesIn = (files: Map<string, string>, directory: string) =>
  [...files.keys()]
    .filter((path) => path.startsWith(`${directory}/`))
    .map((path) => path.slice(directory.length + 1));

const fingerprint = (
  files: InputFingerprint['files'] = [],
): InputFingerprint => ({
  schemaVersion: 1,
  algorithm: 'sha256',
  root: ROOT,
  rules: 'fixed-input-scope-v1-next16-template-v1',
  files,
  digest: createHash('sha256').update(JSON.stringify(files)).digest('hex'),
});

const makeState = (): StaticState => {
  const inventory = inventorySchema.parse({
    schemaVersion: 2,
    extractorVersion: '2',
    source: { fingerprint: DIGEST, files: [] },
    nodes: [{ id: PAGE, kind: 'page', source: SOURCE, slots: [] }],
    edges: [],
    diagnostics: [],
    surfaceAnalysis: {
      sites: [],
      bindings: [],
      storyReferences: [],
      diagnostics: [
        {
          code: 'SURFACE_UNRESOLVED_RENDER_VALUE',
          message: '未対応の描画fixture',
          source: SOURCE,
          anchor: { ownerId: PAGE, syntaxHash: DIGEST, occurrence: 0 },
          entry: { kind: 'product', id: PAGE },
          mountSiteIds: [],
        },
      ],
    },
  });
  return {
    inventory,
    baseline: CORE_BASELINE,
    ledger: {
      schemaVersion: 1,
      profiles: [],
      fixtures: [],
      contracts: [],
      scenarios: [],
      executionGroups: [],
      exceptions: [],
    },
    legacy: LEGACY,
    registrations: 0,
    surfacePending: buildSurfacePending(inventory, []),
    criteriaState: emptyCriteriaState(),
    commonState: emptyCommonSources(),
  };
};

const capture: GitSnapshotCapture = {
  snapshot: {
    schemaVersion: 1,
    mode: 'local',
    objectFormat: 'sha1',
    base: BASE,
    head: HEAD,
    digest: DIGEST,
    indexEntries: [],
    changedPaths: [],
    workingFiles: [],
    reasons: [],
  },
};
let state: StaticState;
const migrated = () => {
  const pending = state.surfacePending;
  const observation = {
    pending,
    observationDigest: surfaceObservationDigest(state.inventory),
  };
  const migration = buildSurfaceMigrationRecord({
    observationBaseSha: BASE,
    ruleDigest: SURFACE_RULE_DIGEST,
    old: observation,
    current: observation,
  });
  return { pending, migration };
};
const setMigration = (files: Map<string, string>, pair = migrated()) => {
  files.set(SURFACE_ARTIFACTS.pending, serializeSurfacePending(pair.pending));
  files.set(SURFACE_ARTIFACTS.migration, JSON.stringify(pair.migration));
};
const expectNoWrites = () => {
  expect(writeArtifact).not.toHaveBeenCalled();
  expect(SAVED.size).toBe(0);
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('CI', '');
  vi.stubEnv('GITHUB_ACTIONS', '');
  state = makeState();
  for (const files of [ARTIFACT_FILES, HEAD_FILES, BASE_FILES, SAVED]) {
    files.clear();
    if (files !== SAVED) files.set(ARTIFACTS.legacy, JSON.stringify(LEGACY));
  }
  for (const files of [ARTIFACT_FILES, HEAD_FILES, BASE_FILES])
    files.set(ARTIFACTS.baseline, serializeBaseline(CORE_BASELINE));
  ARTIFACT_FILES.set(
    ARTIFACTS.migrations,
    JSON.stringify({ schemaVersion: 1, entries: [] }),
  );
  vi.mocked(readArtifact).mockImplementation((_root, path) =>
    ARTIFACT_FILES.get(path),
  );
  vi.mocked(writeArtifact).mockImplementation((_root, path, value) => {
    SAVED.set(path, value);
  });
  vi.mocked(listArtifacts).mockImplementation((_root, directory) =>
    namesIn(ARTIFACT_FILES, directory),
  );
  vi.mocked(readRevisionDirectoryNames).mockImplementation(
    (_root, _ref, directory) => namesIn(HEAD_FILES, directory),
  );
  vi.mocked(readRevisionFile).mockImplementation((_root, ref, path) =>
    (ref === BASE ? BASE_FILES : ref === HEAD ? HEAD_FILES : undefined)?.get(
      path,
    ),
  );
  vi.mocked(resolveGitCommit).mockImplementation((_root, ref) => {
    if (ref === BASE_REF) return BASE;
    if (ref === 'HEAD') return HEAD;
    throw new Error('fixtureの比較元が固定されていません。');
  });
  vi.mocked(assertGitCommit).mockImplementation((_root, sha) => sha);
  vi.mocked(readRevisionLedger).mockResolvedValue(state.ledger);
  vi.mocked(captureInputs).mockResolvedValue(fingerprint());
  vi.mocked(captureGitSnapshot).mockReturnValue(capture);
  vi.mocked(readSnapshotFile).mockImplementation((_capture, revision, path) => {
    const value = revision === 'working' ? ARTIFACT_FILES.get(path) : undefined;
    return value === undefined ? undefined : Buffer.from(value);
  });
  vi.mocked(prepareVerificationDirectory).mockReturnValue(
    `${ROOT}/verification-fixture`,
  );
  vi.mocked(collectStaticState).mockResolvedValue(state);
  const inventory = state.inventory;
  vi.mocked(buildSnapshotInventories).mockReturnValue({
    base: inventory,
    head: inventory,
    index: inventory,
    working: inventory,
  });
});

afterEach(() => vi.unstubAllEnvs());

describe('通常更新の保存境界', () => {
  it('UI移行履歴がなければ通常更新で初期化しない', async () => {
    await expect(refreshLedger(ROOT, 'update')).rejects.toThrow(
      /surface|UI移行/u,
    );
    expectNoWrites();
  });

  it('workingに有効なtupleを置いても固定履歴がなければ通常更新しない', async () => {
    setMigration(ARTIFACT_FILES);
    await expect(refreshLedger(ROOT, 'update')).rejects.toThrow(
      /surface|UI移行/u,
    );
    expectNoWrites();
  });

  it('固定移行後は解消した不足だけを更新し、履歴を上書きしない', async () => {
    setMigration(HEAD_FILES);
    setMigration(ARTIFACT_FILES);
    const pending = { schemaVersion: 1 as const, items: [] };
    vi.mocked(collectStaticState).mockResolvedValueOnce({
      ...state,
      surfacePending: pending,
    });
    await expect(refreshLedger(ROOT, 'update')).resolves.toMatchObject({
      mode: 'update',
    });
    expect(SAVED.get(SURFACE_ARTIFACTS.pending)).toBe(
      serializeSurfacePending(pending),
    );
    expect(namesIn(SAVED, CRITERIA_PENDING_DIR)).toEqual([]);
    expect(SAVED.get(INVENTORY_OUTPUT)).toBe(
      serializeInventory(state.inventory),
    );
    expect(SAVED.has(ARTIFACTS.inventory)).toBe(false);
    expect(SAVED.has(SURFACE_ARTIFACTS.migration)).toBe(false);
  });

  it('通常更新は一致する作り直し承認があっても診断を追加しない', async () => {
    setMigration(HEAD_FILES, {
      ...migrated(),
      pending: { schemaVersion: 1, items: [] },
    });
    setMigration(ARTIFACT_FILES);
    vi.stubEnv(
      'E2E_LEDGER_REBASELINE_APPROVAL',
      JSON.stringify([
        {
          digest: pendingAdditionsDigest({
            core: [],
            surface: state.surfacePending.items.map(surfacePendingKey),
          }),
        },
      ]),
    );

    await expect(refreshLedger(ROOT, 'update')).rejects.toThrow(
      SurfacePendingSubsetError,
    );
    expectNoWrites();
  });

  it('通常更新で行の変わっていない契約不足を追加すると作り直しを案内する', async () => {
    const { site, binding, pending } = surfaceDeficiencyFixture();
    state.inventory.surfaceAnalysis.sites.push(site);
    state.inventory.surfaceAnalysis.bindings.push(binding);
    state.surfacePending = pending;
    const prior = {
      ...migrated(),
      pending: { schemaVersion: 1 as const, items: [] },
    };
    setMigration(HEAD_FILES, prior);
    setMigration(ARTIFACT_FILES, prior);
    const isSiteChanged = vi.fn(() => false);
    vi.mocked(collectStaticState).mockResolvedValueOnce({
      ...state,
      surfaceChanges: {
        base: HEAD,
        revision: HEAD,
        fingerprint: DIGEST,
        assertUnchanged: vi.fn(),
        isSiteChanged,
      },
    });
    vi.stubEnv(
      'E2E_LEDGER_REBASELINE_APPROVAL',
      JSON.stringify([
        {
          digest: pendingAdditionsDigest({
            core: [],
            surface: pending.items.map(surfacePendingKey),
          }),
        },
      ]),
    );
    await expect(refreshLedger(ROOT, 'update')).rejects.toThrow(
      '契約が必要です（update では契約待ちを追加できません。追加するには rebaseline と承認が必要です）',
    );
    expect(isSiteChanged).toHaveBeenCalledWith(site);
    expectNoWrites();
  });

  it('criteriaの不足基準から解消分を除き、新しいIDの不足を保存し、対象の無い文書のファイルを消す', async () => {
    setMigration(HEAD_FILES);
    setMigration(ARTIFACT_FILES);
    const old = criterionFixture();
    const added = criterionFixture({ id: 'sample.feature.remove' });
    HEAD_FILES.set(
      REQUIREMENTS_FILE_FIXTURE,
      behaviorRequirementsFixture([old]),
    );
    HEAD_FILES.set(CRITERIA_PENDING_FILE, JSON.stringify([old.id]));
    ARTIFACT_FILES.set(CRITERIA_PENDING_FILE, JSON.stringify([old.id]));
    ARTIFACT_FILES.set(criteriaPendingPath('retired'), JSON.stringify([]));
    state.criteriaState.requirements.entries.push(old, added);
    state.criteriaState.testLinks.links.push({
      id: old.id,
      file: 'src/sample.test.ts',
      line: 1,
      name: '項目を追加する',
      layer: 'unit',
    });

    await expect(refreshLedger(ROOT, 'update')).resolves.toMatchObject({
      mode: 'update',
    });
    expect(
      parseArtifact(SAVED.get(CRITERIA_PENDING_FILE), CRITERIA_PENDING_FILE),
    ).toEqual([added.id]);
    expect(removeArtifact).toHaveBeenCalledOnce();
    expect(removeArtifact).toHaveBeenCalledWith(
      ROOT,
      criteriaPendingPath('retired'),
    );
  });

  it('共通要件の不足を、入口ごとに保存する', async () => {
    setMigration(HEAD_FILES);
    setMigration(ARTIFACT_FILES);
    const target = 'api:src/app/api/home/route.ts#GET';
    const criterion = criterionFixture({ scope: ['http-api'] });
    state.criteriaState.requirements.entries.push(criterion);
    state.inventory.nodes.push({
      id: target,
      kind: 'api',
      source: { file: 'src/app/api/home/route.ts', line: 1, column: 1 },
      slots: [],
    });

    await refreshLedger(ROOT, 'update');

    expect(
      parseArtifact(
        SAVED.get(ARTIFACTS.commonPending),
        ARTIFACTS.commonPending,
      ),
    ).toEqual({ schemaVersion: 1, targets: { [target]: [criterion.id] } });
    expect(namesIn(SAVED, CRITERIA_PENDING_DIR)).toEqual([]);
  });

  it('固定HEADで解消済みのcriteriaの不足を書き戻さない', async () => {
    setMigration(HEAD_FILES);
    setMigration(ARTIFACT_FILES);
    const old = criterionFixture();
    HEAD_FILES.set(
      REQUIREMENTS_FILE_FIXTURE,
      behaviorRequirementsFixture([old]),
    );
    HEAD_FILES.set(CRITERIA_PENDING_FILE, JSON.stringify([]));
    state.criteriaState.requirements.entries.push(old);

    await expect(refreshLedger(ROOT, 'update')).rejects.toThrow(
      'NEW_CRITERIA_PENDING',
    );
    expectNoWrites();
  });

  it('固定HEADで解消済みの不足をworkingの古い候補で再追加できない', async () => {
    setMigration(HEAD_FILES, {
      ...migrated(),
      pending: { schemaVersion: 1, items: [] },
    });
    setMigration(ARTIFACT_FILES);
    await expect(refreshLedger(ROOT, 'update')).rejects.toThrow(
      '存在しないUI不足',
    );
    expectNoWrites();
  });

  it('作り直しでは明示した比較元を固定し、現在の保留を保存する', async () => {
    const empty = {
      ...migrated(),
      pending: { schemaVersion: 1 as const, items: [] },
    };
    setMigration(BASE_FILES, empty);
    setMigration(HEAD_FILES);
    setMigration(ARTIFACT_FILES);
    const additions = {
      core: [],
      surface: state.surfacePending.items.map(surfacePendingKey),
    };
    await expect(refreshLedger(ROOT, 'rebaseline', BASE_REF)).resolves.toEqual({
      mode: 'rebaseline',
      pendingItems: state.baseline.items.length,
      approvalRequest: {
        entry: { digest: pendingAdditionsDigest(additions), note: '' },
        ...additions,
      },
    });
    expect(captureGitSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ base: BASE, expectedHead: HEAD }),
    );
    expect(SAVED.get(SURFACE_ARTIFACTS.pending)).toBe(
      serializeSurfacePending(state.surfacePending),
    );
    expect(SAVED.has(SURFACE_ARTIFACTS.migration)).toBe(false);
  });

  it('作り直しで保留が減るだけなら承認依頼を出さない', async () => {
    setMigration(BASE_FILES);
    setMigration(HEAD_FILES);
    setMigration(ARTIFACT_FILES);
    const pending = { schemaVersion: 1 as const, items: [] };
    vi.mocked(collectStaticState).mockResolvedValueOnce({
      ...state,
      surfacePending: pending,
    });
    await expect(refreshLedger(ROOT, 'rebaseline', BASE_REF)).resolves.toEqual({
      mode: 'rebaseline',
      pendingItems: state.baseline.items.length,
    });
    expect(SAVED.get(SURFACE_ARTIFACTS.pending)).toBe(
      serializeSurfacePending(pending),
    );
  });

  it.each([
    { isExisting: false, isChanged: false },
    { isExisting: false, isChanged: true },
    { isExisting: true, isChanged: false },
    { isExisting: true, isChanged: true },
  ])('契約待ちの作り直し（既存=$isExisting、行変更=$isChanged）', async ({
    isExisting,
    isChanged,
  }) => {
    const { site, binding, pending } = surfaceDeficiencyFixture();
    state.inventory.surfaceAnalysis.sites.push(site);
    state.inventory.surfaceAnalysis.bindings.push(binding);
    state.surfacePending = pending;
    const prior = {
      ...migrated(),
      pending: isExisting ? pending : { schemaVersion: 1 as const, items: [] },
    };
    setMigration(BASE_FILES, prior);
    setMigration(HEAD_FILES, prior);
    setMigration(ARTIFACT_FILES, prior);
    const isSiteChanged = vi.fn(() => isChanged);
    vi.mocked(collectStaticState).mockResolvedValueOnce({
      ...state,
      surfaceChanges: {
        base: BASE,
        revision: HEAD,
        fingerprint: DIGEST,
        assertUnchanged: vi.fn(),
        isSiteChanged,
      },
    });
    const additions = {
      core: [],
      surface: isExisting ? [] : pending.items.map(surfacePendingKey),
    };
    const entry = { digest: pendingAdditionsDigest(additions), note: '' };
    vi.stubEnv('E2E_LEDGER_REBASELINE_APPROVAL', JSON.stringify([entry]));
    if (isChanged) {
      await expect(refreshLedger(ROOT, 'rebaseline', BASE_REF)).rejects.toThrow(
        isExisting
          ? '行が変わった既存の契約待ち'
          : '行が変わった新しい契約不足',
      );
      expectNoWrites();
    } else {
      await expect(
        refreshLedger(ROOT, 'rebaseline', BASE_REF),
      ).resolves.toEqual({
        mode: 'rebaseline',
        pendingItems: 0,
        ...(isExisting ? {} : { approvalRequest: { entry, ...additions } }),
      });
      expect(SAVED.get(SURFACE_ARTIFACTS.pending)).toBe(
        serializeSurfacePending(pending),
      );
    }
    expect(isSiteChanged).toHaveBeenCalledWith(site);
  });

  it('作り直しではcoreの未解決の呼び出しを入れ替え、両方の一覧を保存する', async () => {
    const empty = {
      ...migrated(),
      pending: { schemaVersion: 1 as const, items: [] },
    };
    setMigration(BASE_FILES, empty);
    setMigration(HEAD_FILES, empty);
    setMigration(ARTIFACT_FILES);
    const baseline: PendingBaseline = {
      schemaVersion: 1,
      items: [
        {
          category: 'source-diagnostic',
          code: 'UNRESOLVED_CALL',
          anchor: { ownerId: PAGE, syntaxHash: DIGEST, occurrence: 0 },
        },
      ],
    };
    vi.mocked(collectStaticState).mockResolvedValueOnce({ ...state, baseline });
    const additions = {
      core: baseline.items.map(pendingKey),
      surface: state.surfacePending.items.map(surfacePendingKey),
    };
    await expect(refreshLedger(ROOT, 'rebaseline', BASE_REF)).resolves.toEqual({
      mode: 'rebaseline',
      pendingItems: baseline.items.length,
      approvalRequest: {
        entry: { digest: pendingAdditionsDigest(additions), note: '' },
        ...additions,
      },
    });
    expect(SAVED.get(ARTIFACTS.baseline)).toBe(serializeBaseline(baseline));
    expect(SAVED.get(SURFACE_ARTIFACTS.pending)).toBe(
      serializeSurfacePending(state.surfacePending),
    );
  });

  it('作り直しでも比較元に無いcoreの契約不足は保存しない', async () => {
    const empty = {
      ...migrated(),
      pending: { schemaVersion: 1 as const, items: [] },
    };
    setMigration(BASE_FILES, empty);
    setMigration(HEAD_FILES, empty);
    setMigration(ARTIFACT_FILES);
    vi.mocked(collectStaticState).mockResolvedValueOnce({
      ...state,
      baseline: {
        schemaVersion: 1,
        items: [
          {
            category: 'deficiency',
            deficiency: {
              target: PAGE,
              aspect: 'contract',
              layer: null,
              caseId: null,
              variant: null,
              actorBindings: null,
              profile: null,
              project: null,
              runtime: null,
            },
          },
        ],
      },
    });
    await expect(refreshLedger(ROOT, 'rebaseline', BASE_REF)).rejects.toThrow(
      '不足を増やす更新はできません',
    );
    expectNoWrites();
  });

  it('作り直しでも作業ツリーの移行記録が変わっていれば保存しない', async () => {
    const history = migrated();
    setMigration(HEAD_FILES, history);
    setMigration(ARTIFACT_FILES, {
      ...history,
      migration: { ...history.migration, ruleDigest: 'e'.repeat(64) },
    });
    await expect(refreshLedger(ROOT, 'rebaseline', BASE_REF)).rejects.toThrow(
      '初期移行記録は変更できません',
    );
    expectNoWrites();
  });

  it('通常更新の静的検査中にGit snapshotが変われば保存しない', async () => {
    setMigration(HEAD_FILES);
    setMigration(ARTIFACT_FILES);
    vi.mocked(captureGitSnapshot)
      .mockReturnValueOnce(capture)
      .mockReturnValueOnce({
        snapshot: { ...capture.snapshot, digest: '0'.repeat(64) },
      });
    await expect(refreshLedger(ROOT, 'update')).rejects.toThrow(
      '固定入力が変化',
    );
    expectNoWrites();
  });

  it.each([
    'CI',
    'GITHUB_ACTIONS',
  ] as const)('%sではwriterが候補検査と保存へ進まない', async (key) => {
    vi.stubEnv(key, 'true');
    await expect(refreshLedger(ROOT, 'rebaseline', BASE_REF)).rejects.toThrow(
      /CI/u,
    );
    await expect(refreshLedger(ROOT, 'update')).rejects.toThrow(/CI/u);
    expect(collectStaticState).not.toHaveBeenCalled();
    expectNoWrites();
  });
});
