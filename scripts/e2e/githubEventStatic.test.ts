import { afterEach, describe, expect, it, vi } from 'vitest';

import { baselineDigest, buildPendingItems, pendingKey } from './baseline';
import { assertCiStaticReport } from './ciStaticReport';
import { serializeCommonPending } from './commonCriteria';
import { readRequirements } from './criteria';
import { writeCriteriaPending } from './criteriaCoverage';
import {
  emptyCommonCoverage,
  emptyCommonSources,
} from './fixtures/commonCriteria';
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
import {
  surfaceDeficiencyFixture,
  surfaceLedgerFixture,
} from './fixtures/surfaceLedger';
import { parseGithubEvent, resolveGithubEventPolicy } from './githubEvent';
import {
  LedgerRebaselineApprovalError,
  pendingAdditionsDigest,
} from './ledgerRebaseline';
import { legacyKey } from './legacy';
import { ARTIFACTS, checkStaticState, type StaticState } from './staticGate';
import { StaticCoreIssuesError } from './staticLedgerFailure';
import { checkSurfaceState, SURFACE_ARTIFACTS } from './surfaceGate';
import { serializeSurfacePending, surfacePendingKey } from './surfaceMigration';
import {
  SURFACE_MIGRATION_INTRODUCTION,
  SURFACE_MIGRATION_V1_ORIGIN,
} from './surfaceMigrationHistory';
import {
  buildSurfacePendingDiagnostic,
  SurfacePendingSubsetError,
} from './surfacePendingDiagnostic';
import * as trustedRevision from './trustedRevision';

import type { CommonTarget } from '../../e2e/ledger/schema';

const roots: ReturnType<typeof createGithubEventGit>[] = [];
// イベントとcoreの比較境界。UI移行は専用の実境界testで照合する。
vi.mock('./surfaceGate', async (original) => ({
  ...(await original<typeof import('./surfaceGate')>()),
  checkSurfaceState: vi.fn(async () => ({
    receipt: surfaceLedgerFixture().receipt,
    addedDiagnostics: [],
  })),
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
  commonState: emptyCommonSources(),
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
    json(ARTIFACTS.legacy, state.legacy);
    json(ARTIFACTS.migrations, { schemaVersion: 1, entries: [] });
    if (withBaseline) json(ARTIFACTS.baseline, state.baseline);
  };
  return { ...repo, state, save };
};

describe('比較元のactive criteriaの移行記録', { timeout: 30_000 }, () => {
  it('共通要件を非適用に変えるときも移行の理由を求め、記録があれば通す', async () => {
    const { root, state, save, write, commit } = createFixture();
    const target = 'api:src/app/api/home/route.ts#GET';
    const criterion = criterionFixture({ scope: ['http-api'] });
    const directory = 'e2e/ledger/common-criteria/home.json';
    const setTargets = (targets: CommonTarget[], keys: string[]) => {
      state.commonState.targets = targets;
      write(directory, JSON.stringify(targets));
      write(
        ARTIFACTS.commonPending,
        serializeCommonPending({
          schemaVersion: 1,
          targets: keys.length ? { [target]: keys } : {},
        }),
      );
    };
    state.inventory.nodes.push({
      id: target,
      kind: 'api',
      source: { file: 'src/app/api/home/route.ts', line: 1, column: 1 },
      slots: [],
    });
    save(state);
    write(REQUIREMENTS_FILE_FIXTURE, behaviorRequirementsFixture([criterion]));
    writeCriteriaPending(root, {});
    state.criteriaState.requirements = readRequirements(root);
    setTargets(
      [{ target, criteria: [{ id: criterion.id, conditions: [] }] }],
      [criterion.id],
    );
    const base = commit('共通要件を適用した台帳');
    const check = (head: string) =>
      checkStaticState({ root, state, revisions: { base, head } });
    expect((await check(base)).issues).toEqual([]);

    setTargets(
      [
        {
          target,
          criteria: [
            {
              id: criterion.id,
              notApplicable: { reason: '通信しない', reference: directory },
            },
          ],
        },
      ],
      [],
    );
    const result = await check(commit('非適用に変える'));
    expect(result.issues).toEqual([
      {
        code: 'MISSING_POLICY_MIGRATION',
        subject: `${target} ${criterion.id}`,
        message: expect.stringContaining(ARTIFACTS.migrations),
      },
    ]);

    write(
      ARTIFACTS.migrations,
      JSON.stringify({
        schemaVersion: 1,
        entries: [
          {
            base,
            policy: result.commonCoverage.narrowed.map(({ id }) => ({
              deltaId: id,
              reason: '通信をやめた',
              reference: directory,
            })),
            legacy: [],
          },
        ],
      }),
    );
    expect((await check(commit('理由を書く'))).issues).toEqual([]);
  });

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
    writeCriteriaPending(root, { sample: [old.id, other.id] });
    const base = commit('activeの要件定義書と不足基準');

    const remaining = status === 'legacy' ? {} : { sample: [other.id] };
    const requirements =
      status === 'legacy'
        ? '# 旧形式の要件定義書'
        : behaviorRequirementsFixture(
            status === 'removed' ? [other] : [{ ...old, status }, other],
          );
    write(REQUIREMENTS_FILE_FIXTURE, requirements);
    writeCriteriaPending(root, remaining);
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

/** マージキューの組のイベントを、組の親と head から組み立てる。 */
const resolveMergeGroup = (root: string, base: string, head: string) => {
  const ref = `refs/heads/gh-readonly-queue/main/pr-42-${head}`;
  return resolveGithubEventPolicy({
    root,
    event: parseGithubEvent({
      name: 'merge_group',
      context: { ...events.merge_group.context, sha: head, ref },
      payload: {
        ...events.merge_group.payload,
        merge_group: {
          ...events.merge_group.payload.merge_group,
          head_sha: head,
          head_ref: ref,
          base_sha: base,
        },
      },
    }),
  });
};

describe('マージキューの移行記録', { timeout: 30_000 }, () => {
  it('比較元にbaselineが無い組は、PR用の初回承認に落とさず止める', async () => {
    const { root, state, save, commit } = createFixture();
    save(state, false);
    const base = commit('baseline未導入');
    save(state);
    const head = commit('baselineを導入');
    const eventPolicy = resolveMergeGroup(root, base, head);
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
    ).rejects.toThrow('マージキューの比較元にbaselineがありません');
  });

  // main が先に進んだあと、古い分岐点の PR が要件を下げ、その分岐点で移行記録を書く。
  const createQueuedDowngrade = () => {
    const { root, state, save, write, git } = createFixture();
    const commitAll = (name: string) => {
      git('add', '--all');
      git('-c', 'core.hooksPath=', 'commit', '--quiet', '-m', name);
      return git('rev-parse', 'HEAD');
    };
    const old = criterionFixture();
    save(state);
    write(REQUIREMENTS_FILE_FIXTURE, behaviorRequirementsFixture([old]));
    writeCriteriaPending(root, { sample: [old.id] });
    const fork = commitAll('activeの要件定義書');
    write('docs/other.md', 'ほかのPR');
    const queueBase = commitAll('ほかのPRがmainに入る');
    git('checkout', '--quiet', '-b', 'feature', fork);
    write(
      REQUIREMENTS_FILE_FIXTURE,
      behaviorRequirementsFixture([{ ...old, status: 'planned' }]),
    );
    writeCriteriaPending(root, {});
    state.criteriaState.requirements = readRequirements(root);
    const downgraded = commitAll('要件を下げる');
    return {
      root,
      state,
      git,
      write,
      commitAll,
      fork,
      queueBase,
      downgraded,
    };
  };

  it.each([
    ['fork', []],
    ['queue-base', ['UNRELATED_MIGRATION', 'MISSING_POLICY_MIGRATION']],
  ] as const)('PRの分岐点で書いた記録だけをキューで使う（記録の位置: %s）', async (recordAt, codes) => {
    const fixture = createQueuedDowngrade();
    const { root, state, git, write, commitAll, fork, queueBase } = fixture;
    const first = await checkStaticState({
      root,
      state,
      revisions: { base: fork, head: fixture.downgraded },
    });
    write(
      ARTIFACTS.migrations,
      JSON.stringify({
        schemaVersion: 1,
        entries: [
          {
            base: recordAt === 'fork' ? fork : queueBase,
            policy: first.criteriaCoverage.downgraded.map(({ delta }) => ({
              deltaId: delta.id,
              reason: '受け入れ条件の対象変更',
              reference: REQUIREMENTS_FILE_FIXTURE,
            })),
            legacy: [],
          },
        ],
      }),
    );
    const prHead = commitAll('移行記録');
    git('checkout', '--quiet', '--detach', queueBase);
    git(
      '-c',
      'core.hooksPath=',
      'merge',
      '--quiet',
      '--no-ff',
      '-m',
      'queue',
      prHead,
    );
    const head = git('rev-parse', 'HEAD');
    const eventPolicy = resolveMergeGroup(root, queueBase, head);
    const result = await checkStaticState({
      root,
      state,
      revisions: { base: queueBase, head, eventPolicy },
    });
    expect(result.issues.map(({ code }) => code).sort()).toEqual(
      [...codes].sort(),
    );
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

/**
 * 同じ分岐点から出た PR A が先に main に入り、main を取り込んでいない PR B をマージした履歴を作る。
 * 検査は組の親・マージ後のツリー・分岐点だけを読むので、B の変更は merged でマージ後の形に書く。
 * 同じコミットを、キュー（merge_group）と main への push の両方で検査する。
 */
const createSiblingMerge = async <T>(
  { root, git, state, commit }: ReturnType<typeof createFixture>,
  write: {
    fork: () => void;
    main: (fork: string) => T | Promise<T>;
    merged?: (input: { fork: string; main: string; written: T }) => void;
  },
) => {
  write.fork();
  const fork = commit('分岐点');
  const written = await write.main(fork);
  const main = commit('PR A が先に入った main');
  git('checkout', '--quiet', '--detach', fork);
  const prHead = commit('PR B');
  git('checkout', '--quiet', '--detach', main);
  git('merge', '--quiet', '--no-ff', '--no-commit', '-s', 'ours', prHead);
  write.merged?.({ fork, main, written });
  const head = commit('PR B をマージ');
  const inspect = async (eventPolicy: ReturnType<typeof resolveMergeGroup>) => {
    const { issues } = await checkStaticState({
      root,
      state,
      revisions: { base: main, head, eventPolicy },
    });
    return issues.map(({ code, subject }) => [code, subject]);
  };
  const issues = {
    mergeGroup: await inspect(resolveMergeGroup(root, main, head)),
    push: await inspect(resolvePush(root, main, head).eventPolicy),
  };
  return { issues, fork, main, written };
};

describe(
  '同じ分岐点の PR が先に main に入ったときの移行記録',
  // 1件の中で3回検査するので、ほかより長く待つ。
  { timeout: 60_000 },
  () => {
    type Entry = {
      base: string;
      policy: { deltaId: string; reason: string; reference: string }[];
      legacy: { from: string; to: string; reason: string }[];
    };
    const first = criterionFixture();
    const second = criterionFixture({ id: 'sample.feature.other' });
    const policy = (deltaId: string) => ({
      deltaId,
      reason: '受け入れ条件の対象変更',
      reference: REQUIREMENTS_FILE_FIXTURE,
    });
    const extra = 'f'.repeat(64);
    const expectBoth = (issues: unknown, expected: unknown[]) =>
      expect(issues).toEqual({ mergeGroup: expected, push: expected });

    /** PR A は first を下げて分岐点で記録を書く。PR B の変更は引数で決める。 */
    const createSiblings = async ({
      entries,
      isSecondDowngraded = false,
    }: {
      entries: (input: {
        recordA: Entry;
        deltaB: string;
        fork: string;
        main: string;
      }) => Entry[];
      isSecondDowngraded?: boolean;
    }) => {
      const fixture = createFixture();
      const { root, state, save, write } = fixture;
      const setActive = (ids: string[]) => {
        write(
          REQUIREMENTS_FILE_FIXTURE,
          behaviorRequirementsFixture(
            [first, second].map((criterion) =>
              ids.includes(criterion.id)
                ? criterion
                : { ...criterion, status: 'planned' },
            ),
          ),
        );
        writeCriteriaPending(root, ids.length ? { sample: ids } : {});
        state.criteriaState.requirements = readRequirements(root);
      };
      const setEntries = (entries: Entry[]) =>
        write(
          ARTIFACTS.migrations,
          JSON.stringify({ schemaVersion: 1, entries }),
        );
      return createSiblingMerge(fixture, {
        fork: () => {
          save(state);
          setActive([first.id, second.id]);
        },
        main: async (fork) => {
          setActive([]);
          const { criteriaCoverage } = await checkStaticState({
            root,
            state,
            revisions: { base: fork, head: fork },
          });
          const deltaOf = (id: string) => {
            const found = criteriaCoverage.downgraded.find(
              (entry) => entry.id === id,
            );
            if (!found) throw new Error(`降格の差分がありません: ${id}`);
            return found.delta.id;
          };
          const deltaA = deltaOf(first.id);
          const recordA = { base: fork, policy: [policy(deltaA)], legacy: [] };
          setActive([second.id]);
          setEntries([recordA]);
          return { recordA, deltaA, deltaB: deltaOf(second.id) };
        },
        merged: ({ fork, main, written }) => {
          if (isSecondDowngraded) setActive([]);
          setEntries(entries({ ...written, fork, main }));
        },
      });
    };

    it('台帳を変えていない PR は、先に入った PR の記録で止まらない', async () => {
      const { issues } = await createSiblings({
        entries: ({ recordA }) => [recordA],
      });
      expectBoth(issues, []);
    });

    it('先に入った PR の旧テストの移動も、後の PR の記録として扱わない', async () => {
      const fixture = createFixture();
      const { state, save, write } = fixture;
      const reason = '新しいテストへ移した';
      const legacyTest = (title: string, fingerprint: string) => {
        const test = {
          profile: 'app',
          file: 'e2e/fixture.spec.ts',
          titlePath: [title],
          project: 'chromium',
          repeatEachIndex: 0,
          expectedStatus: 'passed' as const,
          annotations: [],
          fingerprint: fingerprint.repeat(64),
          serialGroup: null,
        };
        return { ...test, key: legacyKey('app', test) };
      };
      const origin = legacyTest('旧テスト', 'a');
      const registration = {
        caseId: 'case',
        variant: 'default',
        binding: 'main',
      };
      const target = { ...legacyTest('新しいテスト', 'b'), ...registration };
      const { key, fingerprint } = origin;
      const setExecution = (entry: unknown) =>
        write(
          'e2e/ledger/legacy-execution.json',
          JSON.stringify({ schemaVersion: 1, entries: [entry] }),
        );
      const { issues } = await createSiblingMerge(fixture, {
        fork: () => {
          state.legacy.tests = [origin];
          save(state);
          setExecution({ key, fingerprint, disposition: 'local' });
        },
        main: (fork) => {
          state.legacy.tests = [];
          state.legacy.registered = [target];
          save(state);
          setExecution({
            key,
            fingerprint,
            disposition: 'replacement',
            reason,
            origin: { revision: fork, registration: origin },
            replacement: { ...registration, targetKey: target.key },
          });
          write(
            ARTIFACTS.migrations,
            JSON.stringify({
              schemaVersion: 1,
              entries: [
                {
                  base: fork,
                  policy: [],
                  legacy: [{ from: key, to: target.key, reason }],
                },
              ],
            }),
          );
        },
      });
      expectBoth(issues, []);
    });

    it('後の PR が自分で縮めた分は、記録が無ければ止める', async () => {
      const { issues } = await createSiblings({
        entries: ({ recordA }) => [recordA],
        isSecondDowngraded: true,
      });
      expectBoth(issues, [['MISSING_POLICY_MIGRATION', second.id]]);
    });

    it('後の PR が同じ分岐点で書いた記録は、先に入った記録と別に照合する', async () => {
      const { issues } = await createSiblings({
        entries: ({ recordA, deltaB, fork }) => [
          recordA,
          { base: fork, policy: [policy(deltaB)], legacy: [] },
        ],
        isSecondDowngraded: true,
      });
      expectBoth(issues, []);
    });

    it('後の PR が同じ分岐点の記録を2つ足すと、重複として止める', async () => {
      const { issues, fork } = await createSiblings({
        entries: ({ recordA, deltaB, fork }) => [
          recordA,
          { base: fork, policy: [policy(deltaB)], legacy: [] },
          { base: fork, policy: [], legacy: [] },
        ],
        isSecondDowngraded: true,
      });
      expectBoth(issues, [['DUPLICATE_MIGRATION_BASE', fork]]);
    });

    it('後の PR が足した余分な記録は、使われない記録として止める', async () => {
      const { issues } = await createSiblings({
        entries: ({ recordA, fork }) => [
          recordA,
          { base: fork, policy: [policy(extra)], legacy: [] },
        ],
      });
      expectBoth(issues, [['UNUSED_POLICY_MIGRATION', extra]]);
    });

    it('先に入った PR の記録への書き足しは、履歴の変更として止める', async () => {
      const { issues, fork, written } = await createSiblings({
        entries: ({ recordA }) => [
          { ...recordA, policy: [...recordA.policy, policy(extra)] },
        ],
      });
      // UNUSED_POLICY_MIGRATION は delta の ID 順に並ぶ。extra は末尾になる値にしている。
      expectBoth(issues, [
        ['REMOVED_MIGRATION_HISTORY', fork],
        ['UNUSED_POLICY_MIGRATION', written.deltaA],
        ['UNUSED_POLICY_MIGRATION', extra],
      ]);
    });

    it('先に入った PR の記録の削除と、分岐点以外で書いた記録を止める', async () => {
      const { issues, fork, main } = await createSiblings({
        entries: ({ main }) => [{ base: main, policy: [], legacy: [] }],
      });
      expectBoth(issues, [
        ['UNRELATED_MIGRATION', main],
        ['REMOVED_MIGRATION_HISTORY', fork],
      ]);
    });
  },
);

const renderDiagnostic = {
  category: 'render-diagnostic',
  entry: { kind: 'product', id: 'page:src/app/page.tsx' },
  code: 'SURFACE_UNRESOLVED_RENDER_VALUE',
  mountSiteIds: [],
  anchor: {
    ownerId: 'function:render',
    syntaxHash: 'a'.repeat(64),
    occurrence: 0,
  },
} satisfies StaticState['surfacePending']['items'][number];

const createDiagnosticPush = (withCore = true) => {
  const { root, commit, save, state, write } = createFixture();
  const surface = surfaceLedgerFixture();
  const saveSurface = (migration = surface.migration) => {
    write(
      SURFACE_ARTIFACTS.pending,
      serializeSurfacePending(state.surfacePending),
    );
    write(SURFACE_ARTIFACTS.migration, JSON.stringify(migration));
  };
  save(state);
  saveSurface();
  const before = commit('old pending lists');
  const otherBefore = commit('comparison without new pending items');
  if (withCore) {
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
  }
  state.surfacePending.items.push(renderDiagnostic);
  save(state);
  saveSurface();
  const head = commit('new analyzer diagnostics');
  const additions = {
    core: state.baseline.items.map(pendingKey),
    surface: [surfacePendingKey(renderDiagnostic)],
  };
  const entry = { digest: pendingAdditionsDigest(additions), note: '' };
  const approval = JSON.stringify([
    { digest: '0'.repeat(64), note: 'PR #42' },
    entry,
    { digest: 'f'.repeat(64), note: 'PR #43' },
  ]);
  const check = async (
    ledgerRebaselineApproval?: string,
    revisions = resolvePush(root, before, head),
  ) => {
    const actual =
      await vi.importActual<typeof import('./surfaceGate')>('./surfaceGate');
    vi.mocked(checkSurfaceState).mockImplementationOnce(
      actual.checkSurfaceState,
    );
    return checkStaticState({
      root,
      state,
      revisions,
      ledgerRebaselineApproval,
    });
  };
  return {
    root,
    state,
    commit,
    save,
    saveSurface,
    migration: surface.migration,
    head,
    otherBefore,
    additions,
    entry,
    approval,
    check,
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
      commonCoverage: emptyCommonCoverage(),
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
      commonCoverage: emptyCommonCoverage(),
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
      assertCiStaticReport(root, report, revisions.eventPolicy, binding, {
        inventory: state.inventory,
      }),
    ).toMatchObject({
      historicalComparison: 'baseline-not-introduced',
    });
    expect(() =>
      assertCiStaticReport(
        root,
        { ...report, historicalComparison: 'unavailable' },
        revisions.eventPolicy,
        binding,
        { inventory: state.inventory },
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
      receipt: {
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
      },
      addedDiagnostics: [],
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

  it('pushでUI診断だけが増え、承認がなければ追加キーとdigestを返す', async () => {
    const { check, additions, entry } = createDiagnosticPush(false);
    await expect(check()).rejects.toThrow(LedgerRebaselineApprovalError);
    await expect(check()).rejects.toMatchObject({
      reason: 'missing',
      request: { entry, ...additions },
    });
  });

  it('pushではcoreとUIの追加を1つのdigestで承認し、比較SHAが変わっても使える', async () => {
    const { root, commit, otherBefore, additions, entry, approval, check } =
      createDiagnosticPush();
    const request = { entry, ...additions };
    await expect(check()).rejects.toMatchObject({ reason: 'missing', request });
    const report = await check(approval);
    expect(report.issues).toEqual([]);
    expect(report).not.toHaveProperty('addedDiagnostics');

    const otherHead = commit('same analyzer diagnostics');
    const revisions = resolvePush(root, otherBefore, otherHead);
    await expect(check(undefined, revisions)).rejects.toMatchObject({
      reason: 'missing',
      request,
    });
    await expect(check(approval, revisions)).resolves.toMatchObject({
      issues: [],
    });
    const coreOnly = pendingAdditionsDigest({ ...additions, surface: [] });
    await expect(
      check(JSON.stringify([{ digest: coreOnly }]), revisions),
    ).rejects.toMatchObject({ reason: 'unmatched', request });
  });

  it('作り直し承認が不一致でも、保存から漏れたcore診断を証跡に残す', async () => {
    const { check, save, state, approval } = createDiagnosticPush();
    save({ ...state, baseline: { schemaVersion: 1, items: [] } });
    const unmatched = JSON.stringify([{ digest: '0'.repeat(64) }]);
    await expect(check(unmatched)).rejects.toMatchObject({
      name: StaticCoreIssuesError.name,
      coreIssues: expect.arrayContaining([
        expect.objectContaining({ code: 'MISSING_BASELINE_ITEM' }),
      ]),
      surfaceError: expect.objectContaining({ reason: 'unmatched' }),
    });
    const result = await check(approval);
    expect(result.issues.map(({ code }) => code)).toEqual([
      'MISSING_BASELINE_ITEM',
    ]);
  });

  it('作り直し承認が一致しても保存に残った古いcore診断は拒否する', async () => {
    const { check, save, state, approval } = createDiagnosticPush();
    save({
      ...state,
      baseline: {
        ...state.baseline,
        items: [
          ...state.baseline.items,
          {
            category: 'source-diagnostic',
            code: 'UNRESOLVED_CALL',
            anchor: {
              ownerId: 'module:old.ts',
              syntaxHash: 'a'.repeat(64),
              occurrence: 0,
            },
          },
        ],
      },
    });
    const result = await check(approval);
    expect(result.issues.map(({ code }) => code)).toEqual([
      'STALE_BASELINE_ITEM',
    ]);
  });

  it.each([
    { isExisting: false, edit: 'none', expected: 'pass' },
    { isExisting: false, edit: 'outside', expected: 'pass' },
    {
      isExisting: false,
      edit: 'inside',
      expected: 'UI_SURFACE_NEW_DEFICIENCY_CHANGED',
    },
    { isExisting: true, edit: 'none', expected: 'pass' },
    { isExisting: true, edit: 'outside', expected: 'pass' },
    {
      isExisting: true,
      edit: 'inside',
      expected: 'UI_SURFACE_EXISTING_DEFICIENCY_CHANGED',
    },
    {
      isExisting: false,
      edit: 'new-file',
      expected: 'UI_SURFACE_NEW_DEFICIENCY_CHANGED',
    },
  ])('UI契約待ち（既存=$isExisting、変更=$edit）', async ({
    isExisting,
    edit,
    expected,
  }) => {
    const { root, state, save, write, commit } = createFixture();
    const { site, binding, deficiency, pending } = surfaceDeficiencyFixture();
    const { migration } = surfaceLedgerFixture();
    const file = site.source.file;
    const source = [
      'export default function Page() { return (',
      '<button',
      '  onClick={() => {}}',
      '  >保存',
      '</button>',
      '); }',
    ];
    const saveSurface = () => {
      save(state);
      write(
        SURFACE_ARTIFACTS.pending,
        serializeSurfacePending(state.surfacePending),
      );
      write(SURFACE_ARTIFACTS.migration, JSON.stringify(migration));
    };
    const page = {
      id: binding.entry.id,
      kind: 'page' as const,
      source: { file, line: 1, column: 1 },
      slots: [],
    };
    if (edit !== 'new-file') state.inventory.nodes.push(page);
    if (isExisting) {
      state.inventory.surfaceAnalysis.sites.push(site);
      state.inventory.surfaceAnalysis.bindings.push(binding);
      state.surfacePending = pending;
    }
    if (edit !== 'new-file') write(file, source.join('\n'));
    saveSurface();
    const base = commit('比較元のUI');

    if (edit === 'new-file') state.inventory.nodes.push(page);
    if (!isExisting) {
      state.inventory.surfaceAnalysis.sites.push(site);
      state.inventory.surfaceAnalysis.bindings.push(binding);
      state.surfacePending = pending;
    }
    if (edit === 'inside') source[3] = '  >変更';
    if (edit === 'outside') source[0] += ' // コメント';
    write(file, source.join('\n'));
    saveSurface();
    const head = commit('現在のUI');
    const additions = {
      core: [],
      surface: isExisting ? [] : [surfacePendingKey(deficiency)],
    };
    const entry = { digest: pendingAdditionsDigest(additions), note: '' };
    const approval = JSON.stringify([entry]);
    const actual =
      await vi.importActual<typeof import('./surfaceGate')>('./surfaceGate');
    const check = (ledgerRebaselineApproval?: string) => {
      vi.mocked(checkSurfaceState).mockImplementationOnce(
        actual.checkSurfaceState,
      );
      return checkStaticState({
        root,
        state,
        revisions: resolvePush(root, base, head),
        ledgerRebaselineApproval,
      });
    };

    if (expected === 'pass') {
      await expect(check(approval)).resolves.toMatchObject({ issues: [] });
      if (isExisting) {
        await expect(check()).resolves.toMatchObject({ issues: [] });
      } else {
        await expect(check()).rejects.toMatchObject({
          reason: 'missing',
          request: { entry, ...additions },
          surfacePendingError: expect.objectContaining({
            name: SurfacePendingSubsetError.name,
          }),
        });
        await expect(
          check(JSON.stringify([{ digest: '0'.repeat(64) }])),
        ).rejects.toMatchObject({
          reason: 'unmatched',
          request: { entry, ...additions },
        });
      }
    } else {
      const error = await check(approval).catch((error: unknown) => error);
      expect(error).toBeInstanceOf(SurfacePendingSubsetError);
      if (!(error instanceof SurfacePendingSubsetError))
        throw new Error('UI不足の診断がありません');
      expect(error.items).toEqual([deficiency]);
      expect(buildSurfacePendingDiagnostic(error, [binding]).details).toEqual([
        {
          entry: binding.entry.id,
          site: site.id,
          code: expected,
          target: binding.id,
          aspect: 'contract',
        },
      ]);
    }
  });

  it('作り直し承認が一致してもUI移行記録の変更を拒否する', async () => {
    const { check, saveSurface, migration, approval } =
      createDiagnosticPush(false);
    saveSurface({ ...migration, newObservationDigest: '0'.repeat(64) });
    await expect(check(approval)).rejects.toThrow('移行記録は変更できません');
  });

  it('作り直し承認と保存が一致してもUIの観測との食い違いを拒否する', async () => {
    const { check, state, approval } = createDiagnosticPush(false);
    state.surfacePending.items = [];
    await expect(check(approval)).rejects.toThrow(
      '保存UI不足が現在の観測と一致しません',
    );
  });

  it('保留を減らすだけのpushは承認が未設定でも不正でも通す', async () => {
    const { root, head, state, commit, save, saveSurface, check } =
      createDiagnosticPush();
    state.baseline.items = [];
    state.inventory.diagnostics = [];
    state.surfacePending.items = [];
    save(state);
    saveSurface();
    const revisions = resolvePush(root, head, commit('remove diagnostics'));
    await expect(check(undefined, revisions)).resolves.toMatchObject({
      issues: [],
    });
    await expect(check('{', revisions)).resolves.toMatchObject({ issues: [] });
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
