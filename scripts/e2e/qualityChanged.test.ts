import { isNil } from 'ramda';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { SOURCE_READING_TESTS } from './e2eToolsSourceReaders';
import { runLocalCommand } from './environmentCommands';
import { captureInputs } from './fingerprint';
import { snapshotFixture } from './fixtures/selection';
import { verificationFixture } from './fixtures/verification';
import { ensureGateQueue, planGateRun, reportGateStep } from './gateQueue';
import { captureGitSnapshot } from './gitSnapshot';
import { writeArtifact } from './ledgerArtifacts';
import { runQualityChanged } from './qualityChanged';
import { runQualityChecks } from './qualityChecks';
import { runChangedVerification } from './runChangedVerification';
import { writeSelectionProgress } from './selectionProgress';
import { resolveRevisions } from './trustedRevision';
import { prepareVerificationDirectory } from './verificationContext';
import { digestVerificationPlan } from './verificationPlanDigest';
import { loadVerificationArtifacts } from './verificationReceipt';

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { SelectionDecision } from './selectionSchema';

vi.mock('./environmentCommands', async (original) => ({
  ...(await original<typeof import('./environmentCommands')>()),
  runLocalCommand: vi.fn(),
}));
vi.mock('./fingerprint', () => ({ captureInputs: vi.fn() }));
vi.mock('./gateQueue', () => ({
  ensureGateQueue: vi.fn(async () => {}),
  planGateRun: vi.fn(),
  reportGateStage: vi.fn(),
  reportGateStep: vi.fn(),
}));
vi.mock('./gitSnapshot', () => ({ captureGitSnapshot: vi.fn() }));
vi.mock('./ledgerArtifacts', () => ({ writeArtifact: vi.fn() }));
vi.mock('./runChangedVerification', () => ({
  runChangedVerification: vi.fn(),
}));
vi.mock('./trustedRevision', () => ({ resolveRevisions: vi.fn() }));
vi.mock('./verificationContext', () => ({
  prepareVerificationDirectory: vi.fn(),
}));
vi.mock('./verificationReceipt', () => ({
  loadVerificationArtifacts: vi.fn(),
}));

const ROOT = realpathSync(process.cwd());
const DIRECTORY = join(ROOT, 'test-results', 'verification', 'fixture');
const PRIVATE = 'fixture-token=private-text';
const TEMP = realpathSync(tmpdir());
const roots: string[] = [];
const SNAPSHOT = snapshotFixture([]);
const CHANGED_SOURCE = 'src/app/globals.css';
const RUNTIME_INPUT = 'styled-system/css/index.mjs';
const SOURCE_SNAPSHOT = snapshotFixture([
  { origin: 'unstaged', status: 'M', newPath: CHANGED_SOURCE },
]);
const DECLARED_TESTS = SOURCE_READING_TESTS.map(({ file }) => file);
const INPUTS: Awaited<ReturnType<typeof captureInputs>> = {
  schemaVersion: 1,
  algorithm: 'sha256',
  root: ROOT,
  rules: 'fixed-input-scope-v1-next16-template-v1',
  digest: 'd'.repeat(64),
  files: [],
};

const temporaryRoot = () => {
  const root = mkdtempSync(join(TEMP, 'quality-changed-'));
  roots.push(root);
  return root;
};

const writeToolsReport = (resultFile: string, files: string[]) => {
  writeFileSync(
    resultFile,
    JSON.stringify({
      numTotalTests: files.length,
      testResults: files.map((file) => ({
        name: join(ROOT, file).replaceAll('\\', '/'),
      })),
    }),
  );
};

const mockRelatedRun = (files: string[]) => {
  const directory = temporaryRoot();
  const resultFile = join(directory, 'e2e-tools-results.json');
  vi.mocked(captureGitSnapshot).mockReturnValue({
    snapshot: {
      ...SOURCE_SNAPSHOT,
      reasons: [{ code: 'UNVERSIONED_RUNTIME_INPUT', paths: [RUNTIME_INPUT] }],
    },
  });
  vi.mocked(prepareVerificationDirectory).mockReturnValue(directory);
  vi.mocked(runLocalCommand).mockImplementation(async (_tool, args) => {
    if (args[1] === 'related') writeToolsReport(resultFile, files);
    return '';
  });
  return resultFile;
};

const mockSelection = (
  mode: SelectionDecision['mode'],
  shadowRequested = false,
) => {
  const { plan: fullPlan } = verificationFixture();
  const partialPlan = { ...fullPlan };
  const decision: SelectionDecision = {
    schemaVersion: 1,
    mode,
    snapshotDigest: SNAPSHOT.digest,
    base: SNAPSHOT.base,
    head: SNAPSHOT.head,
    rulesDigest: 'f'.repeat(64),
    graphDigest: 'e'.repeat(64),
    fullPlanDigest: digestVerificationPlan(fullPlan),
    caseIds: [],
    targetIds: [],
    requestedRequiredKeys:
      mode === 'docs-only'
        ? []
        : fullPlan.requirements.slice(0, 1).map(({ key }) => key),
    reasons: [],
    coverageGaps: [],
    coverageStatus: 'no-known-gaps',
    sharedSeedPolicy: 'omit',
  };
  const noOp = mode === 'docs-only';
  const fallback = mode === 'full-required';
  const selection = {
    snapshotDigest: SNAPSHOT.digest,
    fullPlanDigest: decision.fullPlanDigest,
    decisionDigest: createHash('sha256')
      .update(`${JSON.stringify(decision)}\n`)
      .digest('hex'),
  };
  const counts = {
    business: 2,
    support: 1,
    required: 3,
    passed: 3,
    stages: 1,
  };
  const partialId = '1'.repeat(12);
  const fullId = '2'.repeat(12);
  const selectionId = '3'.repeat(12);
  const full = { verificationId: fullId, status: 'passed' as const, counts };
  const partial = {
    verificationId: partialId,
    status: 'passed' as const,
    counts,
  };
  vi.mocked(runChangedVerification).mockResolvedValue({
    schemaVersion: 1,
    selectionId,
    runReceiptPath: `test-results/verification/${selectionId}/selection-receipt.json`,
    status: 'passed',
    phase: 'complete',
    decision,
    effectiveSelectionDigest: noOp
      ? null
      : digestVerificationPlan(fallback ? fullPlan : partialPlan),
    partial: noOp ? null : fallback ? full : partial,
    full: fallback || shadowRequested ? full : null,
    shadow:
      !fallback && shadowRequested
        ? {
            status: 'matched',
            missedRequiredKeys: [],
            divergentRequiredKeys: [],
            reasons: [],
          }
        : null,
    shadowRequested,
    noOp,
    failure: null,
  });
  vi.mocked(loadVerificationArtifacts).mockImplementation((_root, id) => {
    const plan = id === partialId ? partialPlan : fullPlan;
    return {
      plan,
      inputsStart: INPUTS,
      inputsEnd: INPUTS,
      receipt: {
        schemaVersion: 1,
        verificationId: id,
        mode: id === partialId ? 'partial' : 'full-required',
        selection,
        status: 'passed',
        phase: 'complete',
        selectionDigest: digestVerificationPlan(plan),
        inputDigestBefore: INPUTS.digest,
        inputDigestAfter: INPUTS.digest,
        checkpoints: [],
        execution: null,
        verification: { counts, issues: [] },
        failure: null,
        sharedSeedRequested: false,
        integrationLegacyExecuted: false,
      },
    };
  });
  return { partialId, fullId };
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(captureInputs).mockResolvedValue(INPUTS);
  vi.mocked(captureGitSnapshot).mockReturnValue({ snapshot: SNAPSHOT });
  vi.mocked(resolveRevisions).mockResolvedValue({
    base: SNAPSHOT.base,
    head: SNAPSHOT.head,
    mode: 'local',
  });
  vi.mocked(prepareVerificationDirectory).mockReturnValue(DIRECTORY);
  vi.mocked(runLocalCommand).mockResolvedValue('');
});

afterEach(() => {
  for (const root of roots.splice(0)) {
    if (dirname(realpathSync(root)) !== TEMP)
      throw new Error('一時ディレクトリが不正です');
    rmSync(root, { recursive: true, force: true });
  }
});

it('readonly lint、依存の向き、未使用コード、型、unit、toolsの順で実行し、部分・全件receiptを照合する', async () => {
  const { partialId, fullId } = mockSelection('partial', true);
  const result = await runQualityChanged(ROOT, { base: 'HEAD' });
  expect(result).toMatchObject({
    schemaVersion: 2,
    status: 'passed',
    phase: 'complete',
    e2eTools: { scope: 'full', reason: 'EMPTY_DIFF', paths: [] },
    verifiedRunIds: [partialId, fullId],
  });
  expect(
    vi
      .mocked(runLocalCommand)
      .mock.calls.map(([command, args, { log }]) => [
        command,
        args.slice(1),
        log,
      ]),
  ).toEqual([
    ['node', ['check'], join(DIRECTORY, 'check-ci.log')],
    ['node', ['src', '--ignore-known'], join(DIRECTORY, 'check-deps.log')],
    ['node', [], join(DIRECTORY, 'check-unused.log')],
    ['node', ['--production'], join(DIRECTORY, 'check-unused-prod.log')],
    ['node', ['typegen'], join(DIRECTORY, 'next-typegen.log')],
    ['node', ['--noEmit'], join(DIRECTORY, 'typecheck.log')],
    [
      'node',
      ['run', '--config', 'vitest.config.ts'],
      join(DIRECTORY, 'test-unit.log'),
    ],
    [
      'node',
      ['run', '--config', 'scripts/e2e/vitest.config.ts'],
      join(DIRECTORY, 'test-e2e-tools.log'),
    ],
  ]);
  expect(runChangedVerification).toHaveBeenCalledExactlyOnceWith(
    ROOT,
    expect.objectContaining({
      base: SNAPSHOT.base,
      signal: expect.any(AbortSignal),
    }),
  );
  expect(loadVerificationArtifacts).toHaveBeenNthCalledWith(1, ROOT, partialId);
  expect(loadVerificationArtifacts).toHaveBeenNthCalledWith(2, ROOT, fullId);
  expect(captureInputs).toHaveBeenCalledTimes(10);
  expect(captureGitSnapshot).toHaveBeenCalledTimes(10);
  expect(writeArtifact).toHaveBeenCalledWith(
    ROOT,
    result.receiptPath,
    expect.stringContaining('"passed"'),
  );
  expect(writeArtifact).toHaveBeenCalledWith(
    ROOT,
    'test-results/quality/changed.json',
    expect.stringContaining(result.qualityId),
  );
});

it('src の変更と版管理外の実入力で related を実行し、両方の receipt に保存する', async () => {
  mockSelection('partial');
  const executedTests = [...DECLARED_TESTS, 'scripts/e2e/selection.test.ts'];
  const resultFile = mockRelatedRun([...executedTests].reverse());
  const result = await runQualityChanged(ROOT, { base: 'HEAD', shadow: false });

  expect(vi.mocked(runLocalCommand).mock.calls.at(-1)?.[1].slice(1)).toEqual([
    'related',
    '--run',
    '--config',
    'scripts/e2e/vitest.config.ts',
    '--reporter=default',
    '--reporter=json',
    `--outputFile.json=${resultFile}`,
    CHANGED_SOURCE,
    RUNTIME_INPUT,
    ...DECLARED_TESTS,
  ]);
  expect(result).toMatchObject({
    schemaVersion: 2,
    status: 'passed',
    checks: { 'test:e2e-tools': 'passed' },
  });
  expect(result.e2eTools).toEqual({
    scope: 'related',
    sources: [CHANGED_SOURCE],
    runtimeInputs: [RUNTIME_INPUT],
    declaredTests: DECLARED_TESTS,
    executedTests: executedTests.sort(),
  });
  const contents = `${JSON.stringify(result, null, 2)}\n`;
  expect(writeArtifact).toHaveBeenCalledWith(
    ROOT,
    result.receiptPath,
    contents,
  );
  expect(writeArtifact).toHaveBeenCalledWith(
    ROOT,
    'test-results/quality/changed.json',
    contents,
  );
});

it.each([
  ['呼び出したセッションの ID', 'local_0123-abcd', 'local_0123-abcd'],
  ['セッションが無ければ null', undefined, null],
])('最初の保存から changed.json に%sを書く', async (_label, id, expected) => {
  const env = { ...process.env };
  Reflect.deleteProperty(env, 'CLAUDE_CODE_HOST_SESSION_ID');
  if (!isNil(id)) env.CLAUDE_CODE_HOST_SESSION_ID = id;
  const result = await runQualityChanged(ROOT, {
    base: 'HEAD',
    shadow: false,
    env,
  });

  const first = vi
    .mocked(writeArtifact)
    .mock.calls.find(
      ([, path]) => path === 'test-results/quality/changed.json',
    );
  expect(JSON.parse(String(first?.[2]))).toMatchObject({
    status: 'running',
    sessionId: expected,
  });
  expect(result.sessionId).toBe(expected);
});

it('並んだ時刻・順番が来た時刻・終わった時刻を changed.json に書く', async () => {
  const ARRIVED = '2026-12-16T01:00:00.000Z';
  const STARTED = '2026-12-16T01:04:00.000Z';
  const FINISHED = '2026-12-16T01:42:00.000Z';
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date(ARRIVED));
    vi.mocked(ensureGateQueue).mockImplementation(async () => {
      vi.setSystemTime(new Date(STARTED));
    });
    const capture = vi.mocked(captureInputs).getMockImplementation();
    vi.mocked(captureInputs).mockImplementation(async (...args) => {
      vi.setSystemTime(new Date(FINISHED));
      if (isNil(capture))
        throw new Error('captureInputs の既定のモックがありません');
      return capture(...args);
    });
    const result = await runQualityChanged(ROOT, {
      base: 'HEAD',
      shadow: false,
    });

    const first = vi
      .mocked(writeArtifact)
      .mock.calls.find(
        ([, path]) => path === 'test-results/quality/changed.json',
      );
    expect(JSON.parse(String(first?.[2]))).toMatchObject({
      status: 'running',
      arrivedAt: ARRIVED,
      startedAt: null,
      finishedAt: null,
    });
    expect(result).toMatchObject({
      arrivedAt: ARRIVED,
      startedAt: STARTED,
      finishedAt: FINISHED,
    });
  } finally {
    vi.useRealTimers();
  }
});

it('全体の段を品質検査・選択の順に予定し、各段の始まりと終わりを報告する', async () => {
  mockSelection('full-required');
  const SELECTION_ID = '3'.repeat(12);
  const selected = vi.mocked(runChangedVerification).getMockImplementation();
  vi.mocked(runChangedVerification).mockImplementation(async (...args) => {
    args[1]?.onReceipt?.({
      phase: 'full-required',
      selectionId: SELECTION_ID,
      receiptPath: `test-results/verification/${SELECTION_ID}/selection-receipt.json`,
    });
    if (isNil(selected))
      throw new Error('runChangedVerification の既定のモックがありません');
    return selected(...args);
  });
  const result = await runQualityChanged(ROOT, { base: 'HEAD', shadow: false });

  expect(result).toMatchObject({ status: 'passed', failure: null });
  expect(vi.mocked(planGateRun).mock.calls).toEqual([
    [
      [
        'check:ci',
        'check:deps',
        'check:unused',
        'check:unused-prod',
        'typecheck',
        'test:unit',
        'test:e2e-tools',
        'selection',
      ],
    ],
  ]);
  expect(vi.mocked(reportGateStep).mock.calls).toEqual([
    ['check:ci', 'running'],
    ['check:ci', 'passed'],
    ['check:deps', 'running'],
    ['check:deps', 'passed'],
    ['check:unused', 'running'],
    ['check:unused', 'passed'],
    ['check:unused-prod', 'running'],
    ['check:unused-prod', 'passed'],
    ['typecheck', 'running'],
    ['typecheck', 'passed'],
    ['test:unit', 'running'],
    ['test:unit', 'passed'],
    ['test:e2e-tools', 'running'],
    ['test:e2e-tools', 'passed'],
    ['selection', 'running'],
    ['selection', 'passed'],
  ]);
});

it('checkpoint の前に related のレポートを照合し、宣言テストが欠けていれば差分選択を起動しない', async () => {
  const resultFile = mockRelatedRun(DECLARED_TESTS.slice(1));
  vi.mocked(captureInputs).mockImplementation(async () => {
    // checkpoint で補われるファイルを、照合時点では実行済みとみなさない。
    if (existsSync(resultFile)) writeToolsReport(resultFile, DECLARED_TESTS);
    return INPUTS;
  });
  const result = await runQualityChanged(ROOT, { base: 'HEAD' });

  expect(result).toMatchObject({
    status: 'failed',
    phase: 'test:e2e-tools',
    failure: 'QUALITY_CHECK_FAILED',
    checks: { 'test:e2e-tools': 'failed' },
    e2eTools: {
      scope: 'related',
      sources: [CHANGED_SOURCE],
      runtimeInputs: [RUNTIME_INPUT],
      declaredTests: DECLARED_TESTS,
      executedTests: null,
    },
  });
  expect(runChangedVerification).not.toHaveBeenCalled();
});

it.each([
  { forceFull: false, reason: 'OUTSIDE_SCOPE', paths: ['e2e/example.spec.ts'] },
  { forceFull: true, reason: 'FORCED', paths: [] },
])('$reason では e2e-tools に固定の全件引数を渡す', async ({
  forceFull,
  reason,
  paths,
}) => {
  const snapshot = forceFull
    ? SOURCE_SNAPSHOT
    : snapshotFixture([
        ...SOURCE_SNAPSHOT.changedPaths,
        { origin: 'unstaged', status: 'M', newPath: 'e2e/example.spec.ts' },
      ]);
  vi.mocked(captureGitSnapshot).mockReturnValue({ snapshot });
  mockSelection(forceFull ? 'full-required' : 'partial');

  const result = await runQualityChanged(ROOT, {
    base: 'HEAD',
    forceFull,
    shadow: false,
  });

  expect(vi.mocked(runLocalCommand).mock.calls.at(-1)?.[1].slice(1)).toEqual([
    'run',
    '--config',
    'scripts/e2e/vitest.config.ts',
  ]);
  expect(result.status).toBe('passed');
  expect(result.e2eTools).toEqual({ scope: 'full', reason, paths });
});

it('前段も含めて順番待ちに並んでから入力を固定する', async () => {
  mockSelection('partial', true);
  const order: string[] = [];
  vi.mocked(ensureGateQueue).mockImplementation(async () => {
    order.push('queue');
  });
  vi.mocked(captureInputs).mockImplementation(async () => {
    order.push('inputs');
    return INPUTS;
  });
  await runQualityChanged(ROOT, { base: 'HEAD' });
  expect(order[0]).toBe('queue');
  expect(order).toContain('inputs');
  expect(ensureGateQueue).toHaveBeenCalledTimes(1);
});

it('差分準備の各段階と子receiptを親へ保存し、安全な内容だけをstderrへ出す', async () => {
  mockSelection('docs-only');
  const selection = vi.mocked(runChangedVerification).getMockImplementation();
  if (selection === undefined) throw new Error('差分fixtureがありません');
  const selectionId = '3'.repeat(12);
  const receiptPath = `test-results/verification/${selectionId}/selection-receipt.json`;
  const phases = [
    'preparation',
    'static-ledger',
    'collection',
    'selection',
    'no-op',
  ] as const;
  vi.mocked(runChangedVerification).mockImplementationOnce(
    async (root, options) => {
      for (const phase of phases) {
        const progress = { phase, selectionId, receiptPath };
        options?.onReceipt?.(progress);
        const contents = vi.mocked(writeArtifact).mock.calls.at(-1)?.[2];
        expect(JSON.parse(contents ?? '{}')).toMatchObject({
          status: 'running',
          phase,
          selectionReceiptPath: receiptPath,
        });
        options?.onProgress?.(progress);
      }
      return selection(root, options);
    },
  );
  const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  try {
    const result = await runQualityChanged(ROOT, {
      shadow: false,
      onProgress: writeSelectionProgress,
    });
    expect(result).toMatchObject({
      status: 'passed',
      phase: 'complete',
      selectionReceiptPath: receiptPath,
      selection: {
        selectionId,
        receiptPath: 'test-results/quality/selection.json',
        runReceiptPath: receiptPath,
      },
    });
    expect(stderr.mock.calls.map(([message]) => message)).toEqual(
      phases.map(
        (phase) =>
          `[e2e-selection] ${JSON.stringify({ phase, selectionId, receiptPath })}\n`,
      ),
    );
    expect(stdout).not.toHaveBeenCalled();
  } finally {
    stderr.mockRestore();
    stdout.mockRestore();
  }
});

it('親receiptの段階保存に失敗したらartifact失敗として記録する', async () => {
  const selectionId = '3'.repeat(12);
  const receiptPath = `test-results/verification/${selectionId}/selection-receipt.json`;
  const onProgress = vi.fn();
  vi.mocked(writeArtifact).mockImplementation((_root, file, contents) => {
    if (
      file.endsWith('/quality-receipt.json') &&
      contents.includes('"phase": "static-ledger"') &&
      contents.includes('"status": "running"')
    )
      throw new Error(PRIVATE);
  });
  vi.mocked(runChangedVerification).mockImplementationOnce(
    async (_root, options) => {
      options?.onReceipt?.({
        phase: 'static-ledger',
        selectionId,
        receiptPath,
      });
      throw new Error('親receipt保存の例外が通知元へ伝わりませんでした');
    },
  );
  const result = await runQualityChanged(ROOT, { shadow: false, onProgress });
  expect(result).toMatchObject({
    status: 'failed',
    phase: 'static-ledger',
    failure: 'ARTIFACT_WRITE_FAILED',
    selectionReceiptPath: receiptPath,
  });
  expect(JSON.stringify(result)).not.toContain(PRIVATE);
  expect(onProgress).not.toHaveBeenCalled();
});

it('全件fallbackの同じrunを二重に照合しない', async () => {
  const { fullId } = mockSelection('full-required', true);
  const result = await runQualityChanged(ROOT, {
    base: 'HEAD',
    forceFull: true,
  });
  expect(result).toMatchObject({ status: 'passed', verifiedRunIds: [fullId] });
  expect(loadVerificationArtifacts).toHaveBeenCalledExactlyOnceWith(
    ROOT,
    fullId,
  );
});

it('CIでは静的比較のSHAと影響比較のSHAを分けて固定する', async () => {
  const staticBase = 'e'.repeat(40);
  vi.mocked(captureGitSnapshot).mockReturnValue({
    snapshot: { ...SOURCE_SNAPSHOT, mode: 'ci' },
  });
  vi.mocked(resolveRevisions).mockResolvedValue({
    base: staticBase,
    head: SNAPSHOT.head,
    mode: 'ci',
    eventPolicy: {
      schemaVersion: 1,
      repository: 'owner/repo',
      event: 'pull_request',
      eventRef: 'refs/pull/1/merge',
      head: SNAPSHOT.head,
      staticBase: { kind: 'comparison', sha: staticBase },
      impactBase: SNAPSHOT.base,
      execution: 'direct-plus-smoke',
    },
  });
  mockSelection('docs-only');
  const result = await runQualityChanged(ROOT, { shadow: false });
  expect(result).toMatchObject({
    status: 'passed',
    base: SNAPSHOT.base,
    e2eTools: { scope: 'full', reason: 'CI', paths: [] },
  });
  expect(captureGitSnapshot).toHaveBeenCalledWith(
    expect.objectContaining({ base: SNAPSHOT.base, eventBase: staticBase }),
  );
  expect(
    vi.mocked(runChangedVerification).mock.calls[0]?.[1],
  ).not.toHaveProperty('base');
});

it('shadowなしのNoOpには子runnerの合格を追加しない', async () => {
  mockSelection('docs-only');
  const result = await runQualityChanged(ROOT, { base: 'HEAD', shadow: false });
  expect(result).toMatchObject({
    status: 'passed',
    selection: { noOp: true, partial: null, full: null },
    verifiedRunIds: [],
  });
  expect(loadVerificationArtifacts).not.toHaveBeenCalled();
});

it('子receiptの実効plan digestが差分選択と違う場合は失敗する', async () => {
  mockSelection('partial');
  const load = vi.mocked(loadVerificationArtifacts).getMockImplementation();
  if (!load) throw new Error('fixtureのreceipt loaderがありません');
  vi.mocked(loadVerificationArtifacts).mockImplementation((...args) => {
    const value = load(...args);
    return {
      ...value,
      receipt: { ...value.receipt, selectionDigest: '0'.repeat(64) },
    };
  });
  const result = await runQualityChanged(ROOT, { base: 'HEAD', shadow: false });
  expect(result).toMatchObject({
    status: 'failed',
    phase: 'receipt',
    failure: 'RECEIPT_MISMATCH',
    verifiedRunIds: [],
  });
});

it('入力またはGitが初期snapshotと違えば次の段階を起動しない', async () => {
  vi.mocked(captureGitSnapshot)
    .mockReturnValueOnce({ snapshot: SNAPSHOT })
    .mockReturnValueOnce({ snapshot: { ...SNAPSHOT, digest: 'f'.repeat(64) } });
  const result = await runQualityChanged(ROOT, { base: 'HEAD' });
  expect(result).toMatchObject({
    status: 'failed',
    phase: 'check:ci',
    failure: 'INPUT_UNSTABLE',
    checks: { 'check:ci': 'failed' },
  });
  expect(runLocalCommand).toHaveBeenCalledOnce();
  expect(runChangedVerification).not.toHaveBeenCalled();
});

it('コマンド失敗では次を実行せず、例外の本文はreceiptでなくfailure.logに残す', async () => {
  vi.mocked(runLocalCommand).mockRejectedValueOnce(new Error(PRIVATE));
  const result = await runQualityChanged(ROOT, { base: 'HEAD' });
  expect(result).toMatchObject({
    status: 'failed',
    failure: 'QUALITY_CHECK_FAILED',
  });
  expect(runLocalCommand).toHaveBeenCalledOnce();
  expect(runChangedVerification).not.toHaveBeenCalled();
  const calls = vi.mocked(writeArtifact).mock.calls;
  const isFailureLog = ([, file]: (typeof calls)[number]) =>
    file.endsWith('/failure.log');
  expect(
    JSON.stringify(calls.filter((call) => !isFailureLog(call))),
  ).not.toContain(PRIVATE);
  const logs = calls.filter(isFailureLog);
  expect(logs).toHaveLength(1);
  expect(logs[0]?.[1]).toMatch(
    /^test-results\/verification\/[^/]+\/failure\.log$/u,
  );
  expect(logs[0]?.[2]).toContain(PRIVATE);
});

it('中断をコマンドへ伝え、コマンドが終了するまでrunを完了しない', async () => {
  const controller = new AbortController();
  const entered = Promise.withResolvers<AbortSignal | undefined>();
  const close = Promise.withResolvers<string>();
  vi.mocked(runLocalCommand).mockImplementationOnce(
    (_tool, _args, { signal }) => {
      entered.resolve(signal);
      return close.promise;
    },
  );
  const pending = runQualityChanged(ROOT, {
    base: 'HEAD',
    signal: controller.signal,
  });
  const signal = await Promise.race([
    entered.promise,
    pending.then(() => undefined),
  ]);
  controller.abort();
  expect(signal?.aborted).toBe(true);
  expect(vi.mocked(writeArtifact).mock.calls.at(-1)?.[2]).toContain(
    '"status": "running"',
  );
  close.reject(new Error(PRIVATE));
  await expect(pending).resolves.toMatchObject({
    status: 'failed',
    failure: 'INTERRUPTED',
  });
  expect(runChangedVerification).not.toHaveBeenCalled();
});

it('指定した検査だけを固定順で実行し、未指定の検査も固定コマンドを照合する', async () => {
  await runQualityChecks({
    root: ROOT,
    directory: DIRECTORY,
    signal: new AbortController().signal,
    checks: ['typecheck', 'check:ci'],
  });
  expect(
    vi.mocked(runLocalCommand).mock.calls.map(([, args]) => args.slice(1)),
  ).toEqual([['check'], ['typegen'], ['--noEmit']]);
  vi.mocked(runLocalCommand).mockClear();
  const root = temporaryRoot();
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({
      scripts: {
        'check:ci': 'biome check',
        'check:deps': 'depcruise src --ignore-known',
        'check:unused': 'knip',
        'check:unused-prod': 'knip --production',
        typecheck: 'next typegen && node node_modules/tsrs/bin/tsrs --noEmit',
        'test:unit': 'vitest run --passWithNoTests',
        'test:e2e-tools': 'vitest run --config scripts/e2e/vitest.config.ts',
      },
    }),
  );
  await expect(
    runQualityChecks({
      root,
      directory: root,
      signal: new AbortController().signal,
      checks: ['check:ci'],
    }),
  ).rejects.toThrow('固定コマンド');
  expect(runLocalCommand).not.toHaveBeenCalled();
});

it('package scriptが固定のreadonlyコマンドから逸脱した場合は実行しない', async () => {
  const root = temporaryRoot();
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ scripts: { 'check:ci': 'biome check --write' } }),
  );
  await expect(
    runQualityChecks({
      root,
      directory: root,
      signal: new AbortController().signal,
    }),
  ).rejects.toThrow('固定コマンド');
  expect(runLocalCommand).not.toHaveBeenCalled();
});

it('実CLIはbase未指定の一時cwdで準備段階の失敗とreceiptを返す', () => {
  const root = temporaryRoot();
  const entry = fileURLToPath(new URL('./qualityChanged.ts', import.meta.url));
  const tsx = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
  const env = { ...process.env };
  for (const name of Object.keys(env))
    if (['CI', 'GITHUB_ACTIONS', 'NODE_OPTIONS'].includes(name.toUpperCase()))
      Reflect.deleteProperty(env, name);
  const output = spawnSync(process.execPath, ['--import', tsx, entry], {
    cwd: root,
    encoding: 'utf8',
    env,
    timeout: 15_000,
    windowsHide: true,
  });
  expect(output.error).toBeUndefined();
  expect(output.status, output.stderr).toBe(1);
  expect(output.stderr).toBe('');
  const receipt = JSON.parse(output.stdout);
  expect(receipt).toMatchObject({
    schemaVersion: 2,
    status: 'failed',
    phase: 'preparation',
    failure: 'PREPARATION_FAILED',
    checks: {},
    e2eTools: null,
  });
  expect(
    JSON.parse(
      readFileSync(join(root, 'test-results/quality/changed.json'), 'utf8'),
    ),
  ).toEqual(receipt);
}, 20_000);

it('UnitのCI分割はVitestに固定引数を追加し、ローカルの入口は全件を流す', async () => {
  const run = (unitShard?: '1/2') =>
    runQualityChecks({
      root: ROOT,
      directory: DIRECTORY,
      signal: new AbortController().signal,
      checks: ['test:unit'],
      ...(unitShard ? { unitShard } : {}),
    });
  await run('1/2');
  await run();
  expect(
    vi.mocked(runLocalCommand).mock.calls.map(([, args]) => args.slice(1)),
  ).toEqual([
    ['run', '--config', 'vitest.config.ts', '--shard', '1/2'],
    ['run', '--config', 'vitest.config.ts'],
  ]);
});
