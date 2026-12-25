import { beforeEach, describe, expect, it, vi } from 'vitest';

import { baselineDigest } from './baseline';
import { APP_SMOKE_CASE, readCiSmokeReference } from './ciBootstrap';
import { readCiLedgers } from './ciContext';
import {
  createCiPartitionManifest,
  validateCiPartitionManifest,
} from './ciPartition';
import { assertCiStaticReport, digestCiSurfaceHistory } from './ciStaticReport';
import { ciPartitionFixture } from './fixtures/ciPartition';
import { inventoryFixture } from './fixtures/selection';
import { surfaceLedgerFixture } from './fixtures/surfaceLedger';
import { loadLedger } from './ledger';
import { readArtifact } from './ledgerArtifacts';
import { legacyKey } from './legacy';
import { ARTIFACTS } from './staticGate';
import {
  SURFACE_MIGRATION_INTRODUCTION,
  SURFACE_MIGRATION_V1_ORIGIN,
  type SurfaceMigrationHistoryProof,
} from './surfaceMigrationHistory';
import { readRevisionFile } from './trustedRevision';
import { digestVerificationPlan } from './verificationPlanDigest';

vi.mock('./ledger', async (original) => ({
  ...(await original<typeof import('./ledger')>()),
  loadLedger: vi.fn(),
}));
vi.mock('./ledgerArtifacts', async (original) => ({
  ...(await original<typeof import('./ledgerArtifacts')>()),
  readArtifact: vi.fn(),
}));
vi.mock('./trustedRevision', async (original) => ({
  ...(await original<typeof import('./trustedRevision')>()),
  readRevisionFile: vi.fn(),
}));

// UI初期移行はsurfaceReceipt.test.tsの独立fixtureで検査する。
vi.mock('./surfaceReceipt', async (original) => ({
  ...(await original<typeof import('./surfaceReceipt')>()),
  assertSurfaceReceipt: vi.fn(),
}));

const root = 'fixture-ci-root';
const baseline = { schemaVersion: 1 as const, items: [] };

const setup = () => {
  const input = ciPartitionFixture();
  const { eventPolicy: policy } = input;
  if (policy.event !== 'pull_request')
    throw new Error('PR fixtureがありません。');
  const report = {
    ...surfaceLedgerFixture().receipt,
    workflow: input.workflow,
    snapshotDigest: input.snapshotDigest,
    inputsDigest: input.inputsDigest,
    status: 'passed',
    mode: 'ci',
    base: policy.staticBase.sha,
    head: policy.head,
    eventPolicy: policy,
    issues: [],
    isBootstrap: false,
    baselineDigest: baselineDigest(baseline),
  };
  vi.mocked(loadLedger).mockResolvedValue(input.ledger);
  vi.mocked(readArtifact).mockImplementation((_root, path) =>
    path === ARTIFACTS.baseline
      ? JSON.stringify(baseline)
      : JSON.stringify(input.legacy),
  );
  vi.mocked(readRevisionFile).mockImplementation((_root, revision, path) => {
    if (revision !== policy.staticBase.sha) return undefined;
    return path === ARTIFACTS.baseline
      ? JSON.stringify(baseline)
      : JSON.stringify(input.smokeReference.legacy);
  });
  return { input, policy, report };
};

const options = { inventory: inventoryFixture() };

beforeEach(() => vi.resetAllMocks());

describe('PRの固定legacy smoke比較元', () => {
  it('履歴移行の証拠を現在のイベントとworkflow・固定入力へ結び付ける', async () => {
    const { input, policy, report } = setup();
    const raw = {
      ...report,
      surfaceMigrationHistory: {
        schemaVersion: 1,
        observationBaseSha: SURFACE_MIGRATION_V1_ORIGIN,
        introductionSha: SURFACE_MIGRATION_INTRODUCTION,
        snapshotDigest: 'd'.repeat(64),
        baselineDigest: report.baselineDigest,
        surfaceMigrationDigest: report.surfaceMigrationDigest,
        surfacePendingDigest: report.surfacePendingDigest,
      } satisfies SurfaceMigrationHistoryProof,
    };
    const checked = assertCiStaticReport(root, raw, policy, report, options);
    const digest = digestCiSurfaceHistory(checked);
    const ledgers = await readCiLedgers(root, policy, raw, report, options);
    expect(ledgers.surfaceMigrationHistoryDigest).toBe(digest);
    expect(digest).toMatch(/^[a-f0-9]{64}$/u);
    expect(
      createCiPartitionManifest({ ...input, ...ledgers }).manifest
        .surfaceMigrationHistoryDigest,
    ).toBe(digest);
    for (const changed of [
      { ...checked, workflow: { ...checked.workflow, runId: '999' } },
      { ...checked, workflow: { ...checked.workflow, attempt: 2 } },
      { ...checked, base: 'd'.repeat(40) },
      { ...checked, head: 'd'.repeat(40) },
      { ...checked, baselineDigest: 'd'.repeat(64) },
      { ...checked, snapshotDigest: 'd'.repeat(64) },
      { ...checked, inputsDigest: 'd'.repeat(64) },
      {
        ...checked,
        eventPolicy: { ...checked.eventPolicy, repository: 'different/repo' },
      },
      {
        ...checked,
        surfaceMigrationHistory: {
          ...raw.surfaceMigrationHistory,
          schemaVersion: 1 as const,
          snapshotDigest: 'e'.repeat(64),
        },
      },
    ])
      expect(digestCiSurfaceHistory(changed)).not.toBe(digest);
    expect(
      digestCiSurfaceHistory(
        assertCiStaticReport(root, report, policy, report, options),
      ),
    ).toBeUndefined();
  });

  it('静的比較元の目録とsmokeのkey digestを結び付ける', async () => {
    const { input, policy, report } = setup();
    const ledgers = await readCiLedgers(root, policy, report, report, options);
    const { manifest, plans } = createCiPartitionManifest({
      ...input,
      ...ledgers,
    });
    expect(manifest.smokeReference).toMatchObject({
      revision: policy.staticBase.sha,
    });
    expect(manifest.changeDecision).toEqual(input.changeDecision);
    expect(plans.storybook.requirements).toEqual([input.storyRow]);
    expect(validateCiPartitionManifest({ ...ledgers, manifest }).plans).toEqual(
      plans,
    );
    if (manifest.smokeReference === null) throw new Error('fixture不足');
    manifest.smokeReference.keyDigest = '0'.repeat(64);
    expect(() => validateCiPartitionManifest({ ...ledgers, manifest })).toThrow(
      /分割/u,
    );
  });

  it('静的証拠が成功でなければ比較元を使わない', async () => {
    const { policy, report } = setup();
    await expect(
      readCiLedgers(
        root,
        policy,
        { ...report, status: 'failed' },
        report,
        options,
      ),
    ).rejects.toThrow();
  });

  it.each([
    [ARTIFACTS.baseline, /由来/u],
    [ARTIFACTS.registrations, /比較元/u],
  ] as const)('比較元の片側だけが欠ける場合は失敗する（%s）', async (missing, message) => {
    const { input, policy, report } = setup();
    vi.mocked(readRevisionFile).mockImplementation((_root, _revision, path) =>
      path === missing
        ? undefined
        : JSON.stringify(
            path === ARTIFACTS.baseline
              ? baseline
              : input.smokeReference.legacy,
          ),
    );
    await expect(
      readCiLedgers(root, policy, report, report, options),
    ).rejects.toThrow(message);
  });

  it.each([
    ARTIFACTS.baseline,
    ARTIFACTS.registrations,
  ])('比較元に%sが無ければ固定smokeの比較元を読まない', (missing) => {
    const { input, policy } = setup();
    vi.mocked(readRevisionFile).mockImplementation((_root, _revision, path) =>
      path === missing
        ? undefined
        : JSON.stringify(
            path === ARTIFACTS.baseline
              ? baseline
              : input.smokeReference.legacy,
          ),
    );
    expect(() => readCiSmokeReference(root, policy)).toThrow(missing);
  });

  it('比較元のsmokeに同数の別キーがある場合も拒否する', async () => {
    const { input, policy, report } = setup();
    const entry = input.smokeReference.legacy.tests.find(
      ({ caseId }) => caseId === APP_SMOKE_CASE,
    );
    if (entry === undefined) throw new Error('fixture不足');
    entry.titlePath = ['別の登録'];
    entry.key = legacyKey(entry.profile, entry);
    const ledgers = await readCiLedgers(root, policy, report, report, options);
    expect(() => createCiPartitionManifest({ ...input, ...ledgers })).toThrow(
      /exact key/u,
    );
  });

  it('現行smokeを同数の別キーに置換しても比較元と一致しない', async () => {
    const { input, policy, report } = setup();
    const entry = input.legacy.tests.find(
      ({ caseId }) => caseId === APP_SMOKE_CASE,
    );
    const smoke = input.fullPlan.requirements.find(
      ({ claim }) => claim?.caseId === APP_SMOKE_CASE,
    );
    if (entry === undefined || smoke === undefined)
      throw new Error('fixture不足');
    entry.titlePath = ['別の登録'];
    entry.key = legacyKey(entry.profile, entry);
    smoke.test.titlePath = entry.titlePath;
    input.changeDecision.fullPlanDigest = digestVerificationPlan(
      input.fullPlan,
    );
    const ledgers = await readCiLedgers(root, policy, report, report, options);
    expect(() => createCiPartitionManifest({ ...input, ...ledgers })).toThrow(
      /exact key/u,
    );
  });
});
