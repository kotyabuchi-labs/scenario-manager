import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { baselineDigest } from './baseline';
import { captureInputs, type InputFingerprint } from './fingerprint';
import {
  emptyCommonCoverage,
  emptyCommonSources,
} from './fixtures/commonCriteria';
import { emptyCriteriaCoverage, emptyCriteriaState } from './fixtures/criteria';
import {
  impactFixture,
  scenariosFile,
  snapshotFixture,
} from './fixtures/selection';
import { surfaceLedgerFixture } from './fixtures/surfaceLedger';
import { githubEventPolicySchema } from './githubEventSchema';
import { captureGitSnapshot, readSnapshotFile } from './gitSnapshot';
import { writeArtifact } from './ledgerArtifacts';
import { IMPACT_RULES_PATH } from './loadImpactRules';
import { PlaywrightSelectionRepresentationError } from './playwrightTestList';
import { prepareChangedVerification } from './prepareChangedVerification';
import {
  prepareVerificationDetails,
  type StaticCollection,
} from './prepareVerification';
import { selectedPreparation } from './selectedPreparation';
import { buildSnapshotInventories } from './snapshotInventory';
import { checkStaticState, collectStaticState } from './staticGate';
import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';
import { resolveRevisions } from './trustedRevision';

import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

vi.mock('./fingerprint', async (original) => ({
  ...(await original<typeof import('./fingerprint')>()),
  captureInputs: vi.fn(),
}));
vi.mock('./gitSnapshot', () => ({
  captureGitSnapshot: vi.fn(),
  readSnapshotFile: vi.fn(),
}));
vi.mock('./ledgerArtifacts', () => ({ writeArtifact: vi.fn() }));
vi.mock('./prepareVerification', () => ({
  prepareVerificationDetails: vi.fn(),
}));
vi.mock('./selectedPreparation', () => ({ selectedPreparation: vi.fn() }));
vi.mock('./snapshotInventory', () => ({ buildSnapshotInventories: vi.fn() }));
vi.mock('./baseline', async (original) => ({
  ...(await original<typeof import('./baseline')>()),
  baselineDigest: vi.fn(),
}));
vi.mock('./staticGate', () => ({
  collectStaticState: vi.fn(),
  checkStaticState: vi.fn(),
}));
vi.mock('./trustedRevision', () => ({ resolveRevisions: vi.fn() }));

const root = resolve('prepare-changed-verification-fixture');
const prefix = 'test-results/quality/changed-fixture';
const env = { ...process.env, CI: '' };
const readme = 'README.md';
const generated = 'styled-system/css/index.mjs';
const artifacts = new Map<string, string>();
const selection = impactFixture();
const snapshot = snapshotFixture([
  { origin: 'unstaged', status: 'M', newPath: readme },
]);
const revisions = {
  base: snapshot.base,
  head: snapshot.head,
  mode: 'local' as const,
};
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const fingerprint = (
  entries: [string, string][] = [[readme, 'docs']],
): InputFingerprint => {
  const files = entries
    .toSorted(([left], [right]) => (left < right ? -1 : left === right ? 0 : 1))
    .map(([path, contents]) => ({
      path,
      kind: 'raw' as const,
      size: Buffer.byteLength(contents),
      sha256: digest(contents),
    }));
  return {
    schemaVersion: 1,
    algorithm: 'sha256',
    root,
    rules: 'fixed-input-scope-v1-next16-template-v1',
    files,
    digest: digest(JSON.stringify(files)),
  };
};
const prepare = (forceFull = false) =>
  prepareChangedVerification({
    root,
    prefix,
    env,
    base: revisions.base,
    forceFull,
  });
const receipt = (name: string): unknown => {
  const contents = artifacts.get(`${prefix}/${name}.json`);
  if (contents === undefined) throw new Error(`receiptがありません: ${name}`);
  return JSON.parse(contents);
};
const configureRuntimeInputs = (inputs: InputFingerprint) => {
  vi.mocked(captureInputs).mockResolvedValue(inputs);
  const prepared: Awaited<ReturnType<typeof prepareVerificationDetails>> = {
    plan: selection.fullPlan,
    inputs,
    scheduleExpected: [],
    integrationExpected: [],
    ledger: selection.ledger,
    discoveries: [],
    registrations: selection.registrations,
    integrationCollection: {
      schemaVersion: 1,
      runner: {
        name: 'vitest',
        version: '4.1.12',
        project: 'integration',
        pool: 'threads',
        maxWorkers: 1,
        includeTaskLocation: true,
      },
      config: 'vitest.integration.collect.config.ts',
      registrations: [],
      discovery: {
        schemaVersion: 1,
        profile: 'integration',
        projects: [],
        errors: [],
        tests: [],
      },
    },
  };
  vi.mocked(prepareVerificationDetails).mockResolvedValue(prepared);
  return prepared.integrationCollection;
};
const requiredKeys = selection.fullPlan.requirements
  .map(({ key }) => key)
  .sort();
const expectFull = (
  result: Awaited<ReturnType<typeof prepare>>,
  code: string,
) => {
  expect(result.decision).toMatchObject({
    mode: 'full-required',
    requestedRequiredKeys: requiredKeys,
  });
  expect(result.decision.reasons).toContainEqual(
    expect.objectContaining({ code }),
  );
  expect(result.effective?.effectiveRequiredKeys).toEqual(requiredKeys);
  expect(receipt('decision')).toEqual(result.decision);
};

const configurePartialSelection = () => {
  const inputs = fingerprint([[scenariosFile, 'changed Storybook test']]);
  configureRuntimeInputs(inputs);
  vi.mocked(captureGitSnapshot).mockReturnValue({
    snapshot: snapshotFixture([
      { origin: 'unstaged', status: 'M', newPath: scenariosFile },
    ]),
  });
};

beforeEach(() => {
  vi.resetAllMocks();
  artifacts.clear();
  configureRuntimeInputs(fingerprint());
  vi.mocked(writeArtifact).mockImplementation((target, file, contents) => {
    expect(target).toBe(root);
    artifacts.set(file, contents);
  });
  vi.mocked(resolveRevisions).mockResolvedValue(revisions);
  vi.mocked(collectStaticState).mockResolvedValue({
    inventory: selection.inventories.working,
    ledger: selection.ledger,
    baseline: selection.baseline,
    discovered: {
      schemaVersion: 1,
      tests: [],
      registered: selection.registrations.tests,
      setups: [],
      groups: selection.registrations.groups,
    },
    registrations: selection.fullPlan.requirements.length,
    surfacePending: surfaceLedgerFixture().pending,
    criteriaState: emptyCriteriaState(),
    commonState: emptyCommonSources(),
  });
  vi.mocked(checkStaticState).mockResolvedValue({
    ...surfaceLedgerFixture().receipt,
    issues: [],
    policyDeltas: [],
    criteriaCoverage: emptyCriteriaCoverage(),
    commonCoverage: emptyCommonCoverage(),
  });
  vi.mocked(baselineDigest).mockReturnValue(digest('baseline'));
  vi.mocked(captureGitSnapshot).mockReturnValue({ snapshot });
  vi.mocked(readSnapshotFile).mockImplementation((_capture, _revision, path) =>
    path === IMPACT_RULES_PATH ? Buffer.from(selection.rawRules) : undefined,
  );
  vi.mocked(buildSnapshotInventories).mockReturnValue(selection.inventories);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('変更選択の準備境界', () => {
  it('新規UI不足の全件を静的証跡に保存し、CLIの要約を10件に制限する', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const onPhase = vi.fn();
    const error = new SurfacePendingSubsetError(
      Array.from({ length: 12 }, (_, index) => ({
        category: 'render-diagnostic',
        entry: { kind: 'product', id: `entry-${index}` },
        siteId: `site-${index}`,
        mountSiteIds: [],
        code: 'private-diagnostic-code',
        anchor: {
          ownerId: 'private-anchor',
          syntaxHash: digest('anchor'),
          occurrence: 0,
        },
      })),
    );
    error.message = 'private-error-message';
    vi.mocked(checkStaticState).mockRejectedValueOnce(error);

    await expect(
      prepareChangedVerification({ root, prefix, env, onPhase }),
    ).rejects.toThrow('UI_SURFACE_PENDING_ADDED');

    const details = Array.from({ length: 12 }, (_, index) => ({
      entry: `entry-${index}`,
      site: `site-${index}`,
      code: 'UI_SURFACE_RENDER_DIAGNOSTIC',
    }));
    expect(receipt('static')).toEqual({
      status: 'failed',
      ...revisions,
      failure: 'UI_SURFACE_PENDING_ADDED',
      details,
    });
    expect(stderr).toHaveBeenCalledExactlyOnceWith(
      `[e2e-static] ${JSON.stringify({
        failure: 'UI_SURFACE_PENDING_ADDED',
        artifactPath: `${prefix}/static.json`,
        total: 12,
        omitted: 2,
        items: details.slice(0, 10),
      })}\n`,
    );
    expect(onPhase.mock.calls).toEqual([['static-ledger']]);
    expect(prepareVerificationDetails).not.toHaveBeenCalled();
    expect(captureGitSnapshot).not.toHaveBeenCalled();
  });

  it.each([
    ['収集', collectStaticState],
    ['検査', checkStaticState],
  ] as const)('%sの未知例外を固定コードで保存する', async (_, operation) => {
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    vi.mocked(operation).mockRejectedValueOnce(
      new Error('private exception with credentials'),
    );

    await expect(prepare()).rejects.toThrow('STATIC_LEDGER_CHECK_FAILED');
    expect(receipt('static')).toEqual({
      status: 'failed',
      ...revisions,
      failure: 'STATIC_LEDGER_CHECK_FAILED',
    });
    expect(stderr).toHaveBeenCalledExactlyOnceWith(
      `[e2e-static] ${JSON.stringify({
        failure: 'STATIC_LEDGER_CHECK_FAILED',
        artifactPath: `${prefix}/static.json`,
      })}\n`,
    );
    expect(prepareVerificationDetails).not.toHaveBeenCalled();
  });

  it('指摘のコードごとの件数だけをCLIへ出し、対象と本文は静的証跡に残す', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const result = await checkStaticState({
      root,
      state: await collectStaticState(root),
      revisions,
    });
    const issue = (code: string, subject: string) => ({
      code,
      subject,
      message: 'private-message',
    });
    const issues = [
      issue('UNUSED_POLICY_MIGRATION', 'private-first'),
      issue('STALE_ARTIFACT', 'private-artifact'),
      issue('UNUSED_POLICY_MIGRATION', 'private-second'),
    ];
    vi.mocked(checkStaticState).mockResolvedValueOnce({ ...result, issues });

    await expect(prepare()).rejects.toThrow('全体静的検査に失敗');
    expect(receipt('static')).toMatchObject({ status: 'failed', issues });
    expect(stderr).toHaveBeenCalledExactlyOnceWith(
      `[e2e-static] ${JSON.stringify({
        failure: 'STATIC_LEDGER_ISSUES',
        artifactPath: `${prefix}/static.json`,
        issueCounts: { UNUSED_POLICY_MIGRATION: 2, STALE_ARTIFACT: 1 },
      })}\n`,
    );
    expect(prepareVerificationDetails).not.toHaveBeenCalled();
  });

  it('開始通知の書き込みが失敗しても静的検査をfailedとして保存する', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const onPhase = vi.fn(() => {
      expect(receipt('static')).toEqual({ status: 'running', ...revisions });
      throw new Error('private progress write error');
    });

    await expect(
      prepareChangedVerification({ root, prefix, env, onPhase }),
    ).rejects.toThrow('STATIC_LEDGER_CHECK_FAILED');
    expect(onPhase).toHaveBeenCalledExactlyOnceWith('static-ledger');
    expect(receipt('static')).toEqual({
      status: 'failed',
      ...revisions,
      failure: 'STATIC_LEDGER_CHECK_FAILED',
    });
    expect(stderr).toHaveBeenCalledExactlyOnceWith(
      `[e2e-static] ${JSON.stringify({
        failure: 'STATIC_LEDGER_CHECK_FAILED',
        artifactPath: `${prefix}/static.json`,
      })}\n`,
    );
    expect(collectStaticState).not.toHaveBeenCalled();
    expect(checkStaticState).not.toHaveBeenCalled();
    expect(prepareVerificationDetails).not.toHaveBeenCalled();
  });

  it('失敗証跡の書き込みが失敗したら、表示せず書き込みエラーを伝播する', async () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const ioError = new Error('write failed');
    vi.mocked(collectStaticState).mockRejectedValueOnce(new Error('private'));
    vi.mocked(writeArtifact)
      .mockImplementationOnce(() => {})
      .mockImplementationOnce(() => {
        throw ioError;
      });

    await expect(prepare()).rejects.toBe(ioError);
    expect(stderr).not.toHaveBeenCalled();
    expect(prepareVerificationDetails).not.toHaveBeenCalled();
  });

  it('M1の失敗を保存し、docs-only候補でも全登録収集と選択へ進まない', async () => {
    const issues = [
      { code: 'STALE_ARTIFACT', subject: 'inventory', message: '保存物が古い' },
    ];
    vi.mocked(checkStaticState).mockImplementationOnce(async () => {
      expect(receipt('static')).toEqual({ status: 'running', ...revisions });
      return {
        ...surfaceLedgerFixture().receipt,
        issues,
        policyDeltas: [],
        criteriaCoverage: emptyCriteriaCoverage(),
        commonCoverage: emptyCommonCoverage(),
      };
    });
    await expect(prepare()).rejects.toThrow('全体静的検査');
    expect(receipt('static')).toMatchObject({
      status: 'failed',
      issues,
      ...revisions,
    });
    expect(vi.mocked(prepareVerificationDetails)).not.toHaveBeenCalled();
    expect(vi.mocked(captureGitSnapshot)).not.toHaveBeenCalled();
    expect(artifacts.has(`${prefix}/decision.json`)).toBe(false);
  });

  it('全体静的検査前後で実入力が変わった場合はGit選択を始めない', async () => {
    const original = fingerprint();
    configureRuntimeInputs(fingerprint([[readme, 'changed during M1']]));
    vi.mocked(captureInputs).mockResolvedValueOnce(original);
    await expect(prepare()).rejects.toThrow('静的検査中に実行入力が変化');
    expect(receipt('static')).toMatchObject({ status: 'passed' });
    expect(vi.mocked(captureGitSnapshot)).not.toHaveBeenCalled();
    expect(artifacts.has(`${prefix}/decision.json`)).toBe(false);
  });

  it('比較元commitを解決できなければ選択結果や静的成功receiptを作らない', async () => {
    vi.mocked(resolveRevisions).mockRejectedValueOnce(
      new Error('比較元commitがありません'),
    );
    await expect(prepare()).rejects.toThrow('比較元commit');
    expect(vi.mocked(collectStaticState)).not.toHaveBeenCalled();
    expect([...artifacts.keys()]).toEqual([]);
  });

  it('固定Git snapshotを読めなければdocs-onlyへ落とさない', async () => {
    vi.mocked(captureGitSnapshot).mockImplementationOnce(() => {
      throw new Error('baseのGit objectがありません');
    });
    await expect(prepare()).rejects.toThrow('Git object');
    expect([...artifacts.keys()]).toEqual([`${prefix}/static.json`]);
  });

  it('現行規則が欠けている場合は固定Git receiptを残して停止する', async () => {
    vi.mocked(readSnapshotFile).mockReturnValueOnce(undefined);
    await expect(prepare()).rejects.toThrow('変更影響規則がありません');
    expect(receipt('git-start')).toEqual(snapshot);
    expect(artifacts.has(`${prefix}/decision.json`)).toBe(false);
  });

  it('現行規則が読めてもbase規則がなければ全必須へ戻る', async () => {
    vi.mocked(readSnapshotFile).mockImplementation((_capture, revision) =>
      revision === 'working' ? Buffer.from(selection.rawRules) : undefined,
    );
    expectFull(await prepare(), 'MISSING_BASE_RULES');
  });

  it('旧graphの再構築に失敗した場合は全必須を保存する', async () => {
    vi.mocked(buildSnapshotInventories).mockImplementation(() => {
      throw new Error('internal graph failure');
    });
    const result = await prepare();
    expectFull(result, 'GRAPH_UNAVAILABLE');
    expect(result.graph.isUnavailable).toBe(true);
    expect(JSON.stringify(receipt('decision'))).not.toContain(
      'internal graph failure',
    );
  });

  it('版管理外の実入力があれば、文書だけの変更でも全必須へ戻る', async () => {
    const inputs = fingerprint([
      [readme, 'docs'],
      [generated, 'ignored'],
    ]);
    configureRuntimeInputs(inputs);
    const capture = {
      snapshot: {
        ...snapshot,
        reasons: [
          { code: 'UNVERSIONED_RUNTIME_INPUT' as const, paths: [generated] },
        ],
      },
    };
    vi.mocked(captureGitSnapshot).mockReturnValue(capture);
    const result = await prepare();
    expectFull(result, 'UNVERSIONED_RUNTIME_INPUT');
    expect(
      result.decision.reasons
        .filter(({ code }) => code === 'UNVERSIONED_RUNTIME_INPUT')
        .flatMap(({ changedPaths }) => changedPaths),
    ).toEqual([generated]);
  });

  it('強制全件では全必須の根拠を保存する', async () => {
    expectFull(await prepare(true), 'FORCED_FULL');
    expect(vi.mocked(selectedPreparation)).not.toHaveBeenCalled();
    expect(vi.mocked(collectStaticState)).toHaveBeenCalledExactlyOnceWith(
      root,
      revisions,
      undefined,
    );
    expect(
      vi.mocked(prepareVerificationDetails),
    ).toHaveBeenCalledExactlyOnceWith(root, undefined);
  });

  it.each([
    ...(['pull_request', 'merge_group', 'workflow_dispatch'] as const).flatMap(
      (event) =>
        [false, true].map((deferRunnerSelection) => ({
          event,
          deferRunnerSelection,
        })),
    ),
  ])('$event の静的比較・Git採取・実行方針とplanner共有 ($deferRunnerSelection)', async ({
    event,
    deferRunnerSelection,
  }) => {
    const isPullRequest = event === 'pull_request';
    const isComparison = event !== 'workflow_dispatch';
    const staticSha = isComparison ? revisions.base : revisions.head;
    const impactBase = isPullRequest ? 'd'.repeat(40) : null;
    const eventPolicy = githubEventPolicySchema.parse({
      schemaVersion: 1,
      event,
      repository: 'owner/repository',
      eventRef: isPullRequest
        ? 'refs/pull/1/merge'
        : event === 'merge_group'
          ? `refs/heads/gh-readonly-queue/develop/pr-1-${revisions.head}`
          : 'refs/heads/develop',
      head: revisions.head,
      staticBase: {
        kind: isComparison ? 'comparison' : 'self',
        sha: staticSha,
      },
      impactBase,
      execution: isPullRequest
        ? 'direct-plus-smoke'
        : event === 'merge_group'
          ? 'static-only'
          : 'full-required',
    });
    const ciRevisions = {
      base: staticSha,
      head: revisions.head,
      mode: 'ci' as const,
      eventPolicy,
    };
    vi.mocked(resolveRevisions).mockResolvedValue(ciRevisions);
    const options = {
      base: impactBase ?? revisions.head,
      expectedHead: revisions.head,
      mode: 'ci',
      ...(isPullRequest ? { eventBase: staticSha } : {}),
    };
    vi.mocked(captureGitSnapshot).mockReturnValue({
      snapshot: {
        ...snapshot,
        mode: 'ci',
        base: options.base,
        ...(isPullRequest ? { eventBase: staticSha } : {}),
      },
    });
    const inputs = fingerprint();
    const integration = configureRuntimeInputs(inputs);
    const collection: StaticCollection = {
      inventory: selection.inventories.working,
      isolated: { ...integration.discovery, profile: 'isolated' },
      storybook: { ...integration.discovery, profile: 'storybook' },
      integration,
    };
    const staticState = await collectStaticState(root);
    vi.mocked(collectStaticState).mockClear();
    vi.mocked(collectStaticState).mockImplementationOnce(
      async (_root, _revisions, onCollected) => {
        if (deferRunnerSelection) expect(onCollected).toBeTypeOf('function');
        else expect(onCollected).toBeUndefined();
        onCollected?.(collection);
        return staticState;
      },
    );
    const result = await prepareChangedVerification({
      root,
      prefix,
      env,
      deferRunnerSelection,
    });
    expect(result.inventory).toBe(staticState.inventory);
    expect(
      vi.mocked(prepareVerificationDetails),
    ).toHaveBeenCalledExactlyOnceWith(
      root,
      deferRunnerSelection ? { inputs, collection } : undefined,
    );
    if (deferRunnerSelection) {
      const shared = vi.mocked(prepareVerificationDetails).mock.calls[0]?.[1];
      expect(shared?.collection).not.toBe(collection);
      expect(shared?.collection.integration).not.toBe(integration);
    }
    expect(vi.mocked(checkStaticState)).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ revisions: ciRevisions }),
    );
    expect(
      vi.mocked(captureGitSnapshot).mock.calls.map(([options]) => options),
    ).toEqual(
      Array.from({ length: 2 }, () => ({
        ...options,
        root,
        runtimeInputPaths: [readme],
      })),
    );
    expect(result.revisions).toEqual(ciRevisions);
    expect(result.eventPolicy).toEqual(eventPolicy);
    expect(vi.mocked(buildSnapshotInventories)).toHaveBeenCalledTimes(
      isPullRequest ? 1 : 0,
    );
    if (isPullRequest) {
      expect(result.decision.mode).toBe(
        deferRunnerSelection ? 'direct' : 'docs-only',
      );
    } else {
      expectFull(result, 'FORCED_FULL');
      const reasons = result.decision.reasons.map(({ code }) => code);
      expect(reasons).toContain('GRAPH_SKIPPED_BY_POLICY');
      expect(reasons).not.toContain('GRAPH_UNAVAILABLE');
    }
  });

  const useEventPolicy = (value: unknown) => {
    const eventPolicy = githubEventPolicySchema.parse({
      schemaVersion: 1,
      repository: 'owner/repository',
      head: revisions.head,
      staticBase: { kind: 'comparison', sha: revisions.base },
      ...(typeof value === 'object' ? value : {}),
    });
    vi.mocked(resolveRevisions).mockResolvedValue({
      ...revisions,
      mode: 'ci',
      eventPolicy,
    });
  };

  it('PRは、CIの計画でだけ直接関係の選択を使う', async () => {
    useEventPolicy({
      event: 'pull_request',
      eventRef: 'refs/pull/1/merge',
      impactBase: revisions.base,
      execution: 'direct-plus-smoke',
    });
    const planned = await prepareChangedVerification({
      root,
      prefix,
      env,
      deferRunnerSelection: true,
    });
    expect(planned.decision.mode).toBe('direct');
    // 直接関係するケースが無ければ、ここでは空のまま渡し、固定smokeは分割で足す。
    expect(planned.effective).toBeNull();
    const local = await prepareChangedVerification({ root, prefix, env });
    expect(local.decision.mode).toBe('docs-only');
  });

  it.each([
    ['e2e/fixtures/actor.ts', undefined, true, 'BROAD_CHANGE'],
    ['tsconfig.json', undefined, true, 'BROAD_CHANGE'],
    ['docs/moved.md', 'e2e/fixtures/actor.ts', true, 'BROAD_CHANGE'],
    ['docs/moved.md', 'supabase/migrations/one.sql', true, 'DATABASE_WIDE'],
    ['e2e/fixtures-extra/helper.ts', undefined, false, undefined],
    ['src/components/elements/Button/index.ts', undefined, false, undefined],
  ] as const)('PRで環境規則に直接一致したときだけ全non-app登録を確定する %s', async (path, oldPath, skip, cause) => {
    useEventPolicy({
      event: 'pull_request',
      eventRef: 'refs/pull/1/merge',
      impactBase: revisions.base,
      execution: 'direct-plus-smoke',
    });
    vi.mocked(captureGitSnapshot).mockReturnValue({
      snapshot: snapshotFixture([
        oldPath
          ? { origin: 'committed', status: 'R', oldPath, newPath: path }
          : { origin: 'committed', status: 'M', newPath: path },
        { origin: 'committed', status: 'M', newPath: scenariosFile },
      ]),
    });
    const result = await prepareChangedVerification({
      root,
      prefix,
      env,
      deferRunnerSelection: true,
    });
    expect(buildSnapshotInventories).toHaveBeenCalledTimes(skip ? 0 : 1);
    const codes = result.decision.reasons.map((row) => row.code);
    if (skip) {
      const keys = selection.fullPlan.requirements
        .filter((row) => row.profile !== 'app')
        .map((row) => row.key)
        .sort();
      expect(result.decision.mode).toBe('direct');
      expect(result.decision.requestedRequiredKeys).toEqual(keys);
      expect(result.effective?.effectiveRequiredKeys).toEqual(keys);
      expect(codes).toContain(cause);
      expect(codes).toContain('GRAPH_SKIPPED_BY_POLICY');
      expect(codes).not.toContain('GRAPH_UNAVAILABLE');
    } else expect(codes).not.toContain('GRAPH_SKIPPED_BY_POLICY');
  });

  it('キューは差分を選ばず、全件の計画を分割に渡す', async () => {
    useEventPolicy({
      event: 'merge_group',
      eventRef: `refs/heads/gh-readonly-queue/develop/pr-1-${revisions.head}`,
      impactBase: null,
      execution: 'static-only',
    });
    expectFull(
      await prepareChangedVerification({
        root,
        prefix,
        env,
        deferRunnerSelection: true,
      }),
      'FORCED_FULL',
    );
    expect(vi.mocked(buildSnapshotInventories)).not.toHaveBeenCalled();
  });

  it('Playwrightの表現不能だけを全件に拡大し、元の全件planと理由を保存する', async () => {
    configurePartialSelection();
    vi.mocked(selectedPreparation).mockImplementationOnce(() => {
      throw new PlaywrightSelectionRepresentationError('test-listの表現不能');
    });
    const result = await prepare();
    expect(vi.mocked(selectedPreparation)).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ plan: selection.fullPlan }),
      expect.objectContaining({
        effectiveRequiredKeys: [
          'preview-base',
          'preview-setup',
          'scenario',
          'scenario-repeat',
        ],
      }),
    );
    expectFull(result, 'RUNNER_SELECTION_UNREPRESENTABLE');
    expect(result.effective?.plan).toEqual(selection.fullPlan);
    expect(result.effective?.selectionDigest).toBe(
      result.decision.fullPlanDigest,
    );
    expect(receipt('effective-selection')).toEqual(result.effective);
  });

  it('通常の登録identityエラーは部分選択の失敗として伝播し、全件planを保存しない', async () => {
    configurePartialSelection();
    const mismatch = new Error('runnerの選択と登録identityが一致しません。');
    vi.mocked(selectedPreparation).mockImplementationOnce(() => {
      throw mismatch;
    });
    await expect(prepare()).rejects.toBe(mismatch);
    expect(vi.mocked(selectedPreparation)).toHaveBeenCalledOnce();
    expect(artifacts.has(`${prefix}/decision.json`)).toBe(false);
    expect(artifacts.has(`${prefix}/effective-selection.json`)).toBe(false);
  });

  it('同一の入力・Git digestを再照合してphase付きreceiptを更新する', async () => {
    const result = await prepare();
    expect(result.decision.mode).toBe('docs-only');
    expect(receipt('git-end')).toEqual({
      phase: 'selection-ready',
      ...snapshot,
    });
    await expect(result.checkpoint('before-run')).resolves.toEqual(snapshot);
    expect(receipt('git-end')).toEqual({ phase: 'before-run', ...snapshot });
    const paths = vi
      .mocked(captureGitSnapshot)
      .mock.calls.map(([options]) => options.runtimeInputPaths);
    expect(paths).toEqual([[readme], [readme], [readme]]);
  });

  it('Git digestだけの変化でも実行前のcheckpointを拒否する', async () => {
    const result = await prepare();
    const after = { ...snapshot, digest: digest('new index') };
    vi.mocked(captureGitSnapshot).mockReturnValueOnce({ snapshot: after });
    await expect(result.checkpoint('before-run')).rejects.toThrow(
      'Git snapshotが変化',
    );
    expect(receipt('git-start')).toEqual(snapshot);
    expect(receipt('git-end')).toEqual({ phase: 'before-run', ...after });
  });

  it('checkpointで新たな実行入力が見つかった場合は同一Git digestでも拒否する', async () => {
    const result = await prepare();
    vi.mocked(captureInputs).mockResolvedValueOnce(
      fingerprint([
        [readme, 'docs'],
        ['src/ignored.ts', 'new file'],
      ]),
    );
    await expect(result.checkpoint('before-run')).rejects.toThrow(
      '変更選択後に実行入力が変化',
    );
    expect(vi.mocked(captureGitSnapshot)).toHaveBeenCalledTimes(2);
    expect(receipt('git-end')).toEqual({
      phase: 'selection-ready',
      ...snapshot,
    });
  });
});
