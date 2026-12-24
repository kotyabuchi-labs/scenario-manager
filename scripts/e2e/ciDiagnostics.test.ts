import { isNil } from 'ramda';
import { expect, it } from 'vitest';

import {
  advanceCiProgress,
  createCiFailure,
  toPublicFailedTests,
} from './ciDiagnostics';
import { rateLimitedStartFailure } from './fixtures/environmentStartFailure';
import { verificationFixture } from './fixtures/verification';

const verificationId = 'abcdef123456';
const replay = { step: 'panda', processFailure: 'descendants-remained' };

it('失敗段階を更新しても判明済みの検証IDと後始末を保持する', () => {
  const execution = advanceCiProgress(
    { phase: 'execution' },
    { phase: 'receipt', verificationId, issueCount: 0, cleanup: 'complete' },
  );
  expect(advanceCiProgress(execution, { phase: 'artifacts' })).toEqual({
    phase: 'artifacts',
    verificationId,
    issueCount: 0,
    cleanup: 'complete',
  });
});

it('自由記述・不正なID・未知段階を公開診断に受け入れない', () => {
  const previous = { phase: 'execution' } as const;
  for (const update of [
    { phase: 'private-token' },
    { phase: 'receipt', verificationId: '../../private' },
    { phase: 'receipt', message: 'secret-token' },
    // 品質検査はplannerの外で流すため、plannerの段階として受け入れない。
    { phase: 'quality' },
    { phase: 'static-ledger', qualityCheck: 'typecheck' },
    { phase: 'receipt', cleanup: 'credential-value' },
  ]) {
    expect(advanceCiProgress(previous, update)).toBe(previous);
  }
});

it('有効なrunとattempt、固定コードと段階だけを公開する', () => {
  const env = {
    ...process.env,
    GITHUB_RUN_ID: '123456',
    GITHUB_RUN_ATTEMPT: '2',
    E2E_LEDGER_BOOTSTRAP_APPROVAL: 'fixture-secret',
  };
  const report = createCiFailure({
    job: 'plan',
    progress: { phase: 'static-ledger' },
    env,
    interrupted: false,
  });
  expect(report).toMatchObject({
    schemaVersion: 1,
    status: 'failed',
    job: 'plan',
    phase: 'static-ledger',
    code: 'CI_STATIC_LEDGER_FAILED',
    workflow: { runId: '123456', attempt: 2 },
  });
  expect(JSON.stringify(report)).not.toContain('fixture-secret');
  expect(
    createCiFailure({
      job: 'storybook',
      progress: { phase: 'receipt', verificationId },
      env: { ...env, GITHUB_RUN_ATTEMPT: '1e2' },
      interrupted: true,
    }),
  ).toMatchObject({
    status: 'failed',
    job: 'storybook',
    phase: 'receipt',
    code: 'CI_INTERRUPTED',
    verificationId,
  });
  expect(
    createCiFailure({
      job: 'plan',
      progress: { phase: 'context' },
      env: { ...env, GITHUB_RUN_ID: 'fixture-secret' },
      interrupted: false,
    }),
  ).not.toHaveProperty('workflow');
});

it('失敗レポートに承認依頼を載せ、スキーマに合わない値を除く', () => {
  const ledgerApproval = {
    entry: { digest: 'a'.repeat(64), note: '' },
    core: ['fixture-core-diagnostic'],
    surface: ['fixture-ui-diagnostic'],
  };
  const input = {
    job: 'plan',
    progress: { phase: 'static-ledger' },
    env: process.env,
    interrupted: false,
    ledgerApproval,
    ledgerApprovalReason: 'unmatched',
  } as const;
  expect(createCiFailure(input)).toMatchObject({
    code: 'CI_STATIC_LEDGER_FAILED',
    reason: 'unmatched',
    ledgerApproval,
  });
  for (const invalid of [
    [ledgerApproval.entry],
    { ...ledgerApproval, entry: { digest: 'invalid', note: '' } },
    {
      ...ledgerApproval,
      entry: { ...ledgerApproval.entry, note: '非公開メモ' },
    },
    { ...ledgerApproval, surface: [123] },
    { ...ledgerApproval, raw: '非公開の承認値' },
  ]) {
    const report = createCiFailure({ ...input, ledgerApproval: invalid });
    expect(report).not.toHaveProperty('ledgerApproval');
    expect(report).not.toHaveProperty('reason');
  }
});

it('固定の歴史再生診断をplanの静的検査失敗だけに追加する', () => {
  const input = {
    job: 'plan',
    progress: { phase: 'static-ledger' },
    env: process.env,
    interrupted: false,
    surfaceReplay: replay,
  } as const;
  expect(createCiFailure(input)).toMatchObject({
    code: 'CI_STATIC_LEDGER_FAILED',
    surfaceReplay: replay,
  });
  expect(
    createCiFailure({
      ...input,
      interrupted: true,
      surfaceReplay: { step: 'panda', processFailure: 'aborted' },
    }),
  ).toMatchObject({
    code: 'CI_INTERRUPTED',
    surfaceReplay: { step: 'panda', processFailure: 'aborted' },
  });
  for (const override of [
    { job: 'storybook' },
    { progress: { phase: 'collection' } },
    { surfaceReplay: { ...replay, step: 'private-step' } },
    { surfaceReplay: { ...replay, processFailure: 'private-cause' } },
    { surfaceReplay: { ...replay, path: 'private-path' } },
  ] as const)
    expect(createCiFailure({ ...input, ...override })).not.toHaveProperty(
      'surfaceReplay',
    );
});

it('計画で宣言済みの実行失敗だけを、宣言のファイルとタイトルで公開する', () => {
  const { plan } = verificationFixture();
  const [first, second] = plan.requirements;
  const [extra] = plan.allowedExtraTests;
  if (isNil(first) || isNil(second) || isNil(extra)) {
    throw new Error('fixture不足');
  }
  const failedTests = toPublicFailedTests(
    [
      { code: 'REQUIRED_NOT_CLEAN_PASS', subject: first.key },
      // 同じテストの重複は1件にまとめる。
      { code: 'REQUIRED_NOT_CLEAN_PASS', subject: first.key },
      // 未実行・照合不一致は件数だけで表し、名前は出さない。
      { code: 'RESULT_MISSING', subject: second.key },
      { code: 'LEGACY_EXTRA_RESULT_FAILED', subject: extra.key },
      // 計画にない識別子は実行時の出力とみなして捨てる。
      { code: 'REQUIRED_NOT_CLEAN_PASS', subject: 'secret-token' },
      { code: 'STAGE_MISSING', subject: 'app-desktop' },
    ],
    plan,
    [],
  );
  expect(failedTests).toEqual([
    {
      code: 'REQUIRED_NOT_CLEAN_PASS',
      profile: first.profile,
      project: first.test.project,
      file: first.test.file,
      titlePath: first.test.titlePath,
    },
    {
      code: 'LEGACY_EXTRA_RESULT_FAILED',
      profile: extra.profile,
      project: extra.test.project,
      file: extra.test.file,
      titlePath: extra.test.titlePath,
    },
  ]);
});

it('失敗テストの終わり方と落ちた行を実行結果から添え、外の場所を持つ結果は使わない', () => {
  const { plan, stage, report } = verificationFixture();
  const [first] = plan.requirements;
  if (isNil(first)) throw new Error('fixture不足');
  const issues = [{ code: 'REQUIRED_NOT_CLEAN_PASS', subject: first.key }];
  const failWith = (failedAt: { file: string; line: number }) => [
    {
      ...stage,
      report: {
        ...report,
        tests: report.tests.map((test) =>
          test.testId === first.test.testId
            ? {
                ...test,
                outcome: 'unexpected',
                results: test.results.map((attempt) => ({
                  ...attempt,
                  status: 'timedOut',
                  errorCount: 1,
                  failedAt,
                })),
              }
            : test,
        ),
      },
    },
  ];
  expect(
    toPublicFailedTests(
      issues,
      plan,
      failWith({ file: 'e2e/pages/sample-page.ts', line: 12 }),
    ),
  ).toMatchObject([
    {
      status: 'timedOut',
      failedAt: { file: 'e2e/pages/sample-page.ts', line: 12 },
    },
  ]);
  for (const file of ['/home/runner/a.ts', '../a.ts', 'C:/a.ts']) {
    const [failedTest] = toPublicFailedTests(
      issues,
      plan,
      failWith({ file, line: 12 }),
    );
    expect(failedTest).toMatchObject({ file: first.test.file });
    expect(failedTest?.failedAt).toBeUndefined();
  }
});

it('公開する失敗テストは20件までに切り詰め、絶対パスは出さない', () => {
  const { plan } = verificationFixture();
  const [base] = plan.requirements;
  if (isNil(base)) throw new Error('fixture不足');
  const requirements = Array.from({ length: 25 }, (_, index) => ({
    ...base,
    key: `key-${index}`,
    test: {
      ...base.test,
      file: index === 0 ? '/home/runner/e2e/sample.spec.ts' : base.test.file,
    },
  }));
  const failedTests = toPublicFailedTests(
    requirements.map(({ key }) => ({
      code: 'REQUIRED_NOT_CLEAN_PASS',
      subject: key,
    })),
    { requirements, allowedExtraTests: [] },
    [],
  );
  expect(failedTests).toHaveLength(20);
  expect(JSON.stringify(failedTests)).not.toContain('/home/runner');
});

it('失敗テストを段階の更新後も保持し、許可外のfieldを受け入れない', () => {
  const failedTests = [
    {
      code: 'REQUIRED_NOT_CLEAN_PASS',
      profile: 'app',
      project: 'desktop',
      file: 'e2e/sample.spec.ts',
      titlePath: ['suite', 'first'],
    },
  ] as const;
  const receipt = advanceCiProgress(
    { phase: 'execution' },
    { phase: 'receipt', verificationId, issueCount: 1, failedTests },
  );
  expect(advanceCiProgress(receipt, { phase: 'artifacts' })).toMatchObject({
    phase: 'artifacts',
    failedTests,
  });
  for (const update of [
    {
      phase: 'receipt',
      failedTests: [{ ...failedTests[0], message: 'secret-token' }],
    },
    {
      phase: 'receipt',
      failedTests: [{ ...failedTests[0], file: '/home/runner/e2e/a.spec.ts' }],
    },
    {
      phase: 'receipt',
      failedTests: [{ ...failedTests[0], code: 'RESULT_MISSING' }],
    },
  ]) {
    expect(advanceCiProgress(receipt, update)).toBe(receipt);
  }
  expect(
    createCiFailure({
      job: 'storybook',
      progress: receipt,
      env: process.env,
      interrupted: false,
    }),
  ).toMatchObject({ phase: 'receipt', failedTests });
});

it('環境の起動の失敗を専用のコードで示し、許可外の値を受け入れない', () => {
  const environmentFailures = [
    {
      stageId: 'app-mobile-chrome',
      phase: 'start',
      start: rateLimitedStartFailure,
    },
  ] as const;
  const [failure] = environmentFailures;
  const previous = { phase: 'execution' } as const;
  const receipt = { phase: 'receipt', verificationId, issueCount: 204 };
  const report = (update: unknown, interrupted = false) =>
    createCiFailure({
      job: 'legacy-mobile',
      progress: advanceCiProgress(previous, update),
      env: process.env,
      interrupted,
    });
  expect(report({ ...receipt, environmentFailures })).toMatchObject({
    code: 'CI_ENVIRONMENT_START_FAILED',
    phase: 'receipt',
    issueCount: 204,
    environmentFailures,
  });
  expect(report({ ...receipt, environmentFailures }, true)).toMatchObject({
    code: 'CI_INTERRUPTED',
  });
  // 環境が起動していれば、これまでどおり結果の照合の失敗として示す。
  expect(report({ ...receipt, environmentFailures: [] }).code).toBe(
    'CI_RECEIPT_INVALID',
  );
  for (const invalid of [
    { ...failure, phase: 'verify' },
    { ...failure, stageId: '../../private' },
    { ...failure, message: 'secret-token' },
    { ...failure, start: { ...failure.start, detail: 'secret-token' } },
    { ...failure, start: { ...failure.start, log: 'secret-token' } },
  ]) {
    const update = { ...receipt, environmentFailures: [invalid] };
    expect(advanceCiProgress(previous, update)).toBe(previous);
    expect(JSON.stringify(report(update))).not.toContain('secret-token');
  }
});

it('照合で止まった比較を固定名のときだけ公開する', () => {
  const failure = (failedCheck: unknown) =>
    createCiFailure({
      job: 'storybook',
      progress: { phase: 'collection' },
      env: process.env,
      interrupted: false,
      failedCheck,
    });
  expect(failure('collection-digest')).toMatchObject({
    code: 'CI_COLLECTION_FAILED',
    failedCheck: 'collection-digest',
  });
  expect(failure('secret-token')).not.toHaveProperty('failedCheck');
  expect(failure(undefined)).not.toHaveProperty('failedCheck');
});
