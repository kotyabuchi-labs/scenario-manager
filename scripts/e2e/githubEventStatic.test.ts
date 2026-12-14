import { afterEach, describe, expect, it, vi } from 'vitest';

import { baselineDigest, buildPendingItems } from './baseline';
import { assertCiStaticReport } from './ciStaticReport';
import { readRequirements } from './criteria';
import {
  behaviorRequirementsFixture,
  criterionFixture,
  emptyCriteriaCoverage,
  emptyCriteriaState,
  REQUIREMENTS_FILE_FIXTURE,
} from './fixtures/criteria';
import { createGithubEventGit } from './fixtures/githubEventGit';
import events from './fixtures/githubEvents.json';
import { createLedgerFixture } from './fixtures/ledger';
import { inventoryFixture } from './fixtures/selection';
import { surfaceLedgerFixture } from './fixtures/surfaceLedger';
import { parseGithubEvent, resolveGithubEventPolicy } from './githubEvent';
import { serializeInventory } from './inventory';
import { LedgerRebaselineApprovalError } from './ledgerRebaseline';
import { legacyKey } from './legacy';
import { ARTIFACTS, checkStaticState, type StaticState } from './staticGate';
import { checkSurfaceState, SURFACE_ARTIFACTS } from './surfaceGate';
import {
  serializeSurfacePending,
  surfacePendingDigest,
} from './surfaceMigration';
import {
  SURFACE_MIGRATION_INTRODUCTION,
  SURFACE_MIGRATION_V1_ORIGIN,
} from './surfaceMigrationHistory';
import * as trustedRevision from './trustedRevision';

const roots: ReturnType<typeof createGithubEventGit>[] = [];
// イベントとcoreの比較境界。UI移行は専用の実境界testで照合する。
vi.mock('./surfaceGate', async (original) => ({
  ...(await original<typeof import('./surfaceGate')>()),
  checkSurfaceState: vi.fn(async () => surfaceLedgerFixture().receipt),
}));
// UI証跡の独立照合はsurfaceReceipt.test.tsで扱う。
vi.mock('./surfaceReceipt', async (original) => ({
  ...(await original<typeof import('./surfaceReceipt')>()),
  assertSurfaceReceipt: vi.fn(),
}));
afterEach(() => {
  vi.restoreAllMocks();
  for (const repo of roots.splice(0)) repo.cleanup();
});

const createState = (): StaticState => ({
  inventory: inventoryFixture(),
  ledger: createLedgerFixture(),
  baseline: { schemaVersion: 1, items: [] },
  legacy: {
    schemaVersion: 1,
    tests: [],
    setups: [],
    groups: [],
    registered: [],
  },
  registrations: 0,
  surfacePending: surfaceLedgerFixture().pending,
  criteriaState: emptyCriteriaState(),
});

const createFixture = () => {
  const repo = createGithubEventGit();
  roots.push(repo);
  const state = createState();
  const json = (file: string, value: unknown) =>
    repo.write(file, `${JSON.stringify(value, null, 2)}\n`);
  const save = (state: StaticState, withBaseline = true) => {
    const { ledger } = state;
    for (const [name, value] of Object.entries({
      'profiles.json': ledger.profiles,
      'fixtures.json': ledger.fixtures,
      'execution-groups.json': ledger.executionGroups,
      'exceptions.json': ledger.exceptions,
      'contracts/schedule.json': ledger.contracts,
      'scenarios/schedule.json': ledger.scenarios,
    }))
      json(`e2e/ledger/${name}`, value);
    repo.write(ARTIFACTS.inventory, serializeInventory(state.inventory));
    json(ARTIFACTS.legacy, state.legacy);
    json(ARTIFACTS.migrations, { schemaVersion: 1, entries: [] });
    if (withBaseline) json(ARTIFACTS.baseline, state.baseline);
  };
  return { ...repo, state, save };
};

describe('比較元のactive criteriaの移行記録', { timeout: 30_000 }, () => {
  it.each([
    'planned',
    'retired',
    'removed',
    'legacy',
  ] as const)('%s への変更に既存のpolicy形式で記録を求める', async (status) => {
    const { root, state, save, write, commit } = createFixture();
    const old = criterionFixture();
    const other = criterionFixture({ id: 'sample.feature.other' });
    save(state);
    write(REQUIREMENTS_FILE_FIXTURE, behaviorRequirementsFixture([old, other]));
    write(
      ARTIFACTS.criteriaPending,
      JSON.stringify({ schemaVersion: 1, ids: [old.id, other.id] }),
    );
    const base = commit('activeの要件定義書と不足基準');

    const remaining = status === 'legacy' ? [] : [other.id];
    const requirements =
      status === 'legacy'
        ? '# 旧形式の要件定義書'
        : behaviorRequirementsFixture(
            status === 'removed' ? [other] : [{ ...old, status }, other],
          );
    write(REQUIREMENTS_FILE_FIXTURE, requirements);
    write(
      ARTIFACTS.criteriaPending,
      JSON.stringify({ schemaVersion: 1, ids: remaining }),
    );
    state.criteriaState.requirements = readRequirements(root);
    const head = commit('要件を下げる');
    const check = () =>
      checkStaticState({ root, state, revisions: { base, head } });

    const result = await check();
    const changed = result.criteriaCoverage.downgraded.find(
      ({ id }) => id === old.id,
    );
    if (!changed) throw new Error('criteriaの降格が記録されていません');
    const affected = status === 'legacy' ? [old.id, other.id] : [old.id];
    expect(result.issues).toHaveLength(affected.length);
    expect(result.issues).toEqual(
      expect.arrayContaining(
        affected.map((id) => ({
          code: 'MISSING_POLICY_MIGRATION',
          subject: id,
          message: expect.stringContaining(REQUIREMENTS_FILE_FIXTURE),
        })),
      ),
    );
    expect(changed.delta).toMatchObject({
      kind: 'CRITERION_DOWNGRADED',
      subject: old.id,
      before: 'active',
      after: status === 'removed' || status === 'legacy' ? null : status,
    });

    write(
      ARTIFACTS.migrations,
      JSON.stringify({
        schemaVersion: 1,
        entries: [
          {
            base,
            policy: result.criteriaCoverage.downgraded.map(({ delta }) => ({
              deltaId: delta.id,
              reason: '受け入れ条件の対象変更',
              reference: REQUIREMENTS_FILE_FIXTURE,
            })),
            legacy: [],
          },
        ],
      }),
    );
    expect((await check()).issues).toEqual([]);
  });
});

const resolvePush = (
  root: string,
  before: string,
  head: string,
  created = false,
) => {
  const eventPolicy = resolveGithubEventPolicy({
    root,
    event: parseGithubEvent({
      name: 'push',
      context: { ...events.push.context, sha: head },
      payload: { ...events.push.payload, before, after: head, created },
    }),
  });
  const { staticBase } = eventPolicy;
  return {
    base: staticBase.kind === 'push-bootstrap' ? head : staticBase.sha,
    head,
    eventPolicy,
  };
};

describe('CI静的検査へのイベント接続', { timeout: 30_000 }, () => {
  it('before不在のpushは既存初回承認を流用せず、完全一致の外部承認を要求する', async () => {
    const { root, commit, save, state } = createFixture();
    save(state);
    const head = commit('approved snapshot');
    const before = '0'.repeat(40);
    const revisions = resolvePush(root, before, head, true);
    const approval = {
      event: 'push',
      repository: 'example/project',
      ref: 'refs/heads/develop',
      before,
      head,
      baselineDigest: baselineDigest(state.baseline),
    };
    await expect(checkStaticState({ root, state, revisions })).rejects.toThrow(
      '外部承認',
    );
    for (const value of [
      { base: head, head, digest: approval.baselineDigest },
      { ...approval, ref: 'refs/heads/main' },
      { ...approval, repository: 'another/project' },
      { ...approval, baselineDigest: 'f'.repeat(64) },
    ]) {
      await expect(
        checkStaticState({
          root,
          state,
          revisions,
          bootstrapApproval: JSON.stringify(value),
        }),
      ).rejects.toThrow('外部承認');
    }
    await expect(
      checkStaticState({
        root,
        state,
        revisions,
        bootstrapApproval: JSON.stringify(approval),
      }),
    ).resolves.toEqual({
      ...surfaceLedgerFixture().receipt,
      issues: [],
      policyDeltas: [],
      criteriaCoverage: emptyCriteriaCoverage(),
      isBootstrap: true,
      historicalComparison: 'unavailable',
    });
    await expect(
      checkStaticState({
        root,
        state,
        revisions: { ...revisions, base: before },
        bootstrapApproval: JSON.stringify(approval),
      }),
    ).rejects.toThrow('base/head');
  });

  it('実在するbeforeのbaselineが未導入でもPR承認はpushへ流用できない', async () => {
    const { root, commit, save, state } = createFixture();
    save(state, false);
    const before = commit('before baseline rollout');
    save(state);
    const head = commit('with baseline');
    const revisions = resolvePush(root, before, head);
    expect(revisions.eventPolicy.staticBase).toEqual({
      kind: 'comparison',
      sha: before,
    });
    const digest = baselineDigest(state.baseline);
    for (const approval of [
      undefined,
      { base: before, head, digest },
      {
        event: 'push',
        repository: 'example/project',
        ref: 'refs/heads/main',
        before,
        head,
        baselineDigest: digest,
      },
    ]) {
      await expect(
        checkStaticState({
          root,
          state,
          revisions,
          ...(approval ? { bootstrapApproval: JSON.stringify(approval) } : {}),
        }),
      ).rejects.toThrow('外部承認');
    }
    const result = await checkStaticState({
      root,
      state,
      revisions,
      bootstrapApproval: JSON.stringify({
        event: 'push',
        repository: 'example/project',
        ref: 'refs/heads/develop',
        before,
        head,
        baselineDigest: digest,
      }),
    });
    expect(result).toEqual({
      ...surfaceLedgerFixture().receipt,
      issues: [],
      policyDeltas: [],
      criteriaCoverage: emptyCriteriaCoverage(),
      isBootstrap: true,
      historicalComparison: 'baseline-not-introduced',
    });
    const binding = {
      workflow: { runId: '123', attempt: 1 },
      snapshotDigest: 'a'.repeat(64),
      inputsDigest: 'b'.repeat(64),
    };
    const report = {
      ...binding,
      status: 'passed',
      mode: 'ci',
      ...revisions,
      ...result,
      baselineDigest: digest,
    };
    expect(
      assertCiStaticReport(root, report, revisions.eventPolicy, binding),
    ).toMatchObject({
      historicalComparison: 'baseline-not-introduced',
    });
    expect(() =>
      assertCiStaticReport(
        root,
        { ...report, historicalComparison: 'unavailable' },
        revisions.eventPolicy,
        binding,
      ),
    ).toThrow('由来');
  });

  it('baselineだけ欠落したPRは正確な旧承認でも拒否する', async () => {
    const { root, commit, save, state } = createFixture();
    save(state, false);
    const base = commit('legacy without baseline');
    save(state);
    const head = commit('with baseline');
    const eventPolicy = resolveGithubEventPolicy({
      root,
      event: parseGithubEvent({
        name: 'pull_request',
        ...events.pull_request,
        payload: {
          ...events.pull_request.payload,
          pull_request: {
            base: {
              ...events.pull_request.payload.pull_request.base,
              sha: base,
            },
            head: { sha: head },
          },
        },
      }),
    });
    await expect(
      checkStaticState({
        root,
        state,
        revisions: { base, head, eventPolicy },
        bootstrapApproval: JSON.stringify({
          base,
          head,
          digest: baselineDigest(state.baseline),
        }),
      }),
    ).rejects.toThrow('baselineとlegacy目録の両方');
  });

  it('承認済みの履歴再生から既存の移行記録・契約・旧登録を引き継ぐ', async () => {
    const { root, commit, save, state, write } = createFixture();
    const base = commit('ledger未導入のイベント比較元');
    const oldTest = {
      profile: 'app',
      file: 'e2e/fixture.spec.ts',
      titlePath: ['維持する旧テスト'],
      project: 'chromium',
      repeatEachIndex: 0,
      expectedStatus: 'passed' as const,
      annotations: [],
      fingerprint: 'a'.repeat(64),
      serialGroup: null,
    };
    state.legacy.tests.push({ ...oldTest, key: legacyKey('app', oldTest) });
    const oldMigration = { base: 'd'.repeat(40), policy: [], legacy: [] };
    const migrations = (entries: unknown[]) =>
      write(
        ARTIFACTS.migrations,
        JSON.stringify({ schemaVersion: 1, entries }),
      );
    save(state);
    migrations([oldMigration]);
    const introduced = commit('UI初期移行導入時の保存物');
    const head = commit('公開対象のHEAD');
    const revisions = { base, head };
    const bootstrapApproval = JSON.stringify({
      base,
      head,
      digest: baselineDigest(state.baseline),
    });
    const { readRevisionFile, readRevisionLedger } = trustedRevision;
    const revision = (sha: string) =>
      sha === SURFACE_MIGRATION_INTRODUCTION ? introduced : sha;
    const read = vi
      .spyOn(trustedRevision, 'readRevisionFile')
      .mockImplementation((root, sha, path) =>
        readRevisionFile(root, revision(sha), path),
      );
    vi.spyOn(trustedRevision, 'readRevisionLedger').mockImplementation(
      (root, sha) => readRevisionLedger(root, revision(sha)),
    );
    const receipt = surfaceLedgerFixture().receipt;
    const digest = 'a'.repeat(64);
    const withHistory = {
      ...receipt,
      surfaceMigrationHistory: {
        schemaVersion: 1,
        observationBaseSha: SURFACE_MIGRATION_V1_ORIGIN,
        introductionSha: SURFACE_MIGRATION_INTRODUCTION,
        snapshotDigest: digest,
        baselineDigest: digest,
        surfaceMigrationDigest: digest,
        surfacePendingDigest: digest,
      },
    } satisfies Awaited<ReturnType<typeof checkSurfaceState>>;
    const check = (current = state, approval = bootstrapApproval) =>
      checkStaticState({
        root,
        state: current,
        revisions,
        bootstrapApproval: approval,
      });
    const checkWithHistory = (current = state) => {
      vi.mocked(checkSurfaceState).mockResolvedValueOnce(withHistory);
      return check(current);
    };

    expect((await check()).issues.map(({ code }) => code)).toContain(
      'UNRELATED_MIGRATION',
    );
    expect(read).not.toHaveBeenCalledWith(
      root,
      SURFACE_MIGRATION_INTRODUCTION,
      expect.anything(),
    );
    await expect(check(state, '')).rejects.toThrow('外部承認');
    expect((await checkWithHistory()).issues).toEqual([]);

    migrations([
      {
        ...oldMigration,
        policy: [
          {
            deltaId: digest,
            reason: '過去の理由を書き換え',
            reference: 'docs/fixture.md',
          },
        ],
      },
    ]);
    expect((await checkWithHistory()).issues.map(({ code }) => code)).toEqual(
      expect.arrayContaining([
        'UNRELATED_MIGRATION',
        'REMOVED_MIGRATION_HISTORY',
      ]),
    );
    migrations([]);
    expect((await checkWithHistory()).issues.map(({ code }) => code)).toContain(
      'REMOVED_MIGRATION_HISTORY',
    );
    migrations([
      oldMigration,
      { ...oldMigration, base: SURFACE_MIGRATION_INTRODUCTION },
    ]);
    expect((await checkWithHistory()).issues.map(({ code }) => code)).toContain(
      'UNRELATED_MIGRATION',
    );

    const reduced = structuredClone(state);
    reduced.ledger.contracts = [];
    reduced.legacy.tests = [];
    save(reduced);
    migrations([oldMigration, { ...oldMigration, base }]);
    expect(
      (await checkWithHistory(reduced)).issues.map(({ code }) => code),
    ).toEqual(
      expect.arrayContaining(['MISSING_POLICY_MIGRATION', 'REMOVED_LEGACY']),
    );
    expect(
      (await checkWithHistory(reduced)).issues.map(({ code }) => code),
    ).not.toContain('UNRELATED_MIGRATION');
  });

  it('実在するbeforeのpushではheadの不足増加を拒否する', async () => {
    const { root, commit, save, state } = createFixture();
    save(state);
    const before = commit('old baseline');
    state.inventory.diagnostics.push({
      code: 'UNRESOLVED_CALL',
      message: '呼出先が不明です',
      severity: 'warning',
      anchor: {
        ownerId: 'module:file.txt',
        syntaxHash: 'a'.repeat(64),
        occurrence: 0,
      },
    });
    state.baseline.items = buildPendingItems([], state.inventory.diagnostics);
    save(state);
    const head = commit('new debt');
    const revisions = resolvePush(root, before, head);
    const result = await checkStaticState({ root, state, revisions });
    expect(result.isBootstrap).toBe(false);
    expect(result.issues.map(({ code }) => code)).toContain('NEW_PENDING_ITEM');
  });

  it('作り直しの承認が両一覧と一致すれば、coreの未解決の呼び出しの追加だけを通す', async () => {
    const { root, commit, save, state, ...repo } = createFixture();
    save(state);
    const before = commit('old baseline');
    state.inventory.diagnostics.push({
      code: 'UNRESOLVED_CALL',
      message: '呼出先が不明です',
      severity: 'warning',
      anchor: {
        ownerId: 'module:file.txt',
        syntaxHash: 'a'.repeat(64),
        occurrence: 0,
      },
    });
    state.baseline.items = buildPendingItems([], state.inventory.diagnostics);
    save(state);
    const surface = surfaceLedgerFixture();
    repo.write(
      SURFACE_ARTIFACTS.pending,
      serializeSurfacePending(surface.pending),
    );
    repo.write(SURFACE_ARTIFACTS.migration, JSON.stringify(surface.migration));
    const head = commit('analyzer debt');
    const revisions = resolvePush(root, before, head);
    const approval = (baselineDigestValue: string) =>
      JSON.stringify({
        base: revisions.base,
        head: revisions.head,
        pendingDigest: surfacePendingDigest(surface.pending),
        baselineDigest: baselineDigestValue,
      });

    const result = await checkStaticState({
      root,
      state,
      revisions,
      ledgerRebaselineApproval: approval(baselineDigest(state.baseline)),
    });
    expect(result.issues.map(({ code }) => code)).not.toContain(
      'NEW_PENDING_ITEM',
    );
    await expect(
      checkStaticState({
        root,
        state,
        revisions,
        ledgerRebaselineApproval: approval('0'.repeat(64)),
      }),
    ).rejects.toThrow(LedgerRebaselineApprovalError);
  });

  it('scheduleは固定HEADの保存済みbaselineがない場合、旧初回承認で通さない', async () => {
    const { root, commit, save, state } = createFixture();
    save(state, false);
    const head = commit('missing baseline');
    save(state);
    const eventPolicy = resolveGithubEventPolicy({
      root,
      event: parseGithubEvent({
        name: 'schedule',
        ...events.schedule,
        context: { ...events.schedule.context, sha: head },
      }),
    });
    await expect(
      checkStaticState({
        root,
        state,
        revisions: { base: head, head, eventPolicy },
        bootstrapApproval: JSON.stringify({
          base: head,
          head,
          digest: baselineDigest(state.baseline),
        }),
      }),
    ).rejects.toThrow('固定HEADに保存済みbaseline');
  });
});
