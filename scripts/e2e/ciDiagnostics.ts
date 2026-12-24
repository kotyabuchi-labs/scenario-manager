import { isNil } from 'ramda';
import { z } from 'zod';

import { ciFailedCheckSchema } from './ciCheckFailure';
import { ciShardIdSchema, ciWorkflowSchema } from './ciPartitionSchema';
import { publicEnvironmentFailureSchema } from './environmentStartFailure';
import {
  approvalFailureReasonSchema,
  approvalRequestSchema,
} from './ledgerRebaseline';
import { surfaceReplayDiagnosticSchema } from './surfaceReplayFailure';
import { verificationTestKey } from './verificationPlan';
import {
  verificationAttemptSchema,
  verificationContextSchema,
  verificationReportSchema,
} from './verificationSchema';

import type {
  VerificationPlan,
  VerificationStageResult,
} from './verificationSchema';

export const ciJobSchema = z.enum([
  'plan',
  ...ciShardIdSchema.options,
  'aggregate',
]);
const ciPhaseSchema = z.enum([
  'arguments',
  'context',
  'inputs',
  'static-ledger',
  'selection',
  'manifest',
  'collection',
  'execution',
  'receipt',
  'aggregate',
  'artifacts',
]);
// 実行して落ちたことを示すテスト単位の固定コード。未実行・照合不一致は件数だけで表す。
const failedTestCodeSchema = z.enum([
  'REQUIRED_NOT_CLEAN_PASS',
  'LEGACY_EXTRA_RESULT_FAILED',
  'VITEST_NOT_CLEAN_PASS',
]);
const MAX_FAILED_TESTS = 20;
const MAX_FAILED_TEST_TEXT = 200;
const MAX_FAILED_TEST_TITLES = 8;
const failedTestText = z.string().min(1).max(MAX_FAILED_TEST_TEXT);
const failedTestSchema = z.strictObject({
  code: failedTestCodeSchema,
  profile: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/u),
  project: z.string().max(MAX_FAILED_TEST_TEXT),
  // 実行環境の場所を出さないよう、プロジェクト内の相対パスだけを受け入れる。
  file: failedTestText.regex(/^(?![\\/])(?![A-Za-z]:)/u),
  titlePath: z.array(failedTestText).min(1).max(MAX_FAILED_TEST_TITLES),
  // 時間切れか途中の失敗かと、どの行で落ちたか。分からないときは出さない。
  status: verificationAttemptSchema.shape.status.optional(),
  failedAt: verificationAttemptSchema.shape.failedAt,
});
const ciEnvironmentFailureSchema = publicEnvironmentFailureSchema.extend({
  stageId: verificationContextSchema.shape.stageId,
});
const ciProgressSchema = z.strictObject({
  phase: ciPhaseSchema,
  verificationId: verificationContextSchema.shape.verificationId.optional(),
  issueCount: z.number().int().nonnegative().optional(),
  // 確認できた場合だけcompleteとする。unknownは回収漏れの断定を含まない。
  cleanup: z.enum(['complete', 'unknown']).optional(),
  failedTests: z.array(failedTestSchema).max(MAX_FAILED_TESTS).optional(),
  environmentFailures: z.array(ciEnvironmentFailureSchema).optional(),
});

type CiJob = z.infer<typeof ciJobSchema>;
type CiProgressUpdate = z.infer<typeof ciProgressSchema>;
type CiProgress = (update: CiProgressUpdate) => void;

const phaseFailure = {
  arguments: ['CI_ARGUMENTS_INVALID', 'CIコマンドの引数を確認してください。'],
  context: [
    'CI_CONTEXT_INVALID',
    'CIイベント、checkout、依存jobの結果を確認してください。',
  ],
  inputs: [
    'CI_INPUTS_INVALID',
    '固定入力とGit snapshotの一致を確認してください。',
  ],
  'static-ledger': [
    'CI_STATIC_LEDGER_FAILED',
    '静的台帳と全登録の照合に失敗しました。',
  ],
  selection: [
    'CI_SELECTION_FAILED',
    '変更選択と実行対象の照合に失敗しました。',
  ],
  manifest: [
    'CI_MANIFEST_INVALID',
    '同じrun attemptの分割manifestを確認してください。',
  ],
  collection: [
    'CI_COLLECTION_FAILED',
    'runnerの登録とplannerの収集結果を確認してください。',
  ],
  execution: ['CI_EXECUTION_FAILED', 'runnerの起動または実行に失敗しました。'],
  receipt: [
    'CI_RECEIPT_INVALID',
    'runner結果、保存した証拠、後始末を確認してください。',
  ],
  aggregate: [
    'CI_AGGREGATE_FAILED',
    '依存jobの結果と同じattemptの分割成果物を確認してください。',
  ],
  artifacts: ['CI_ARTIFACTS_FAILED', 'CI成果物の保存に失敗しました。'],
} as const satisfies Record<
  CiProgressUpdate['phase'],
  readonly [string, string]
>;

const environmentStartFailure = [
  'CI_ENVIRONMENT_START_FAILED',
  '専用環境を起動できず、その段のテストは実行していません。environmentFailuresの読み方はdocs/testing/e2e-environment.mdの「起動に失敗したときの原因」にあります。',
] as const;

/** 許可済みフィールドだけを保持し、前の段階で判明したrunner IDと件数を引き継ぐ。 */
export const advanceCiProgress = (
  previous: CiProgressUpdate,
  rawUpdate: unknown,
): CiProgressUpdate => {
  const next = ciProgressSchema.safeParse(rawUpdate);
  if (!next.success) return previous;
  const {
    phase,
    verificationId,
    issueCount,
    cleanup,
    failedTests,
    environmentFailures,
  } = next.data;
  return {
    phase,
    verificationId: verificationId ?? previous.verificationId,
    issueCount: issueCount ?? previous.issueCount,
    cleanup: cleanup ?? previous.cleanup,
    failedTests: failedTests ?? previous.failedTests,
    environmentFailures: environmentFailures ?? previous.environmentFailures,
  };
};

const clipText = (value: string) =>
  [...value].slice(0, MAX_FAILED_TEST_TEXT).join('');

const findFailedAttempts = (
  stages: readonly Pick<VerificationStageResult, 'report'>[],
) =>
  new Map(
    stages.flatMap(({ report }) => {
      const parsed = verificationReportSchema.safeParse(report);
      if (!parsed.success) return [];
      return parsed.data.tests.flatMap((test) => {
        const attempt = test.results.find(({ errorCount }) => errorCount > 0);
        return isNil(attempt)
          ? []
          : [
              [
                verificationTestKey(parsed.data.profile, test),
                attempt,
              ] as const,
            ];
      });
    }),
  );

/**
 * 実行して落ちたテストを、計画で宣言済みのものに限って公開診断の形にする。
 * 名前は列挙時の宣言（リポジトリのテスト定義）から取る。
 * 実行結果からは終わり方と落ちた行だけを取り、出力やエラー本文は使わない。
 */
export const toPublicFailedTests = (
  issues: readonly { code: string; subject: string }[],
  plan: Pick<VerificationPlan, 'requirements' | 'allowedExtraTests'>,
  stages: readonly Pick<VerificationStageResult, 'report'>[],
) => {
  const attempts = findFailedAttempts(stages);
  const declared = new Map(
    [...plan.requirements, ...plan.allowedExtraTests].map((entry) => [
      entry.key,
      entry,
    ]),
  );
  const reported = new Set<string>();
  const failedTests: z.infer<typeof failedTestSchema>[] = [];
  for (const { code, subject } of issues) {
    if (failedTests.length >= MAX_FAILED_TESTS) break;
    const failure = failedTestCodeSchema.safeParse(code);
    const entry = declared.get(subject);
    if (!failure.success || isNil(entry) || reported.has(subject)) continue;
    reported.add(subject);
    const attempt = attempts.get(subject);
    const failedTest = failedTestSchema.safeParse({
      code: failure.data,
      profile: entry.profile,
      project: clipText(entry.test.project),
      file: clipText(entry.test.file),
      titlePath: entry.test.titlePath
        .slice(-MAX_FAILED_TEST_TITLES)
        .map(clipText),
      status: attempt?.status,
      failedAt: attempt?.failedAt,
    });
    if (failedTest.success) failedTests.push(failedTest.data);
  }
  return failedTests;
};

/** 例外・子プロセス出力・イベントpayloadを含まない固定形式の公開診断を作る。 */
export const createCiFailure = (input: {
  job: CiJob | null;
  progress: CiProgressUpdate;
  env: NodeJS.ProcessEnv;
  interrupted: boolean;
  surfaceReplay?: unknown;
  failedCheck?: unknown;
  ledgerApproval?: unknown;
  ledgerApprovalReason?: unknown;
}) => {
  const { job, env, interrupted } = input;
  const progress = advanceCiProgress({ phase: 'context' }, input.progress);
  const surfaceReplay =
    job === 'plan' && progress.phase === 'static-ledger'
      ? surfaceReplayDiagnosticSchema.safeParse(input.surfaceReplay)
      : undefined;
  const failedCheck = ciFailedCheckSchema.safeParse(input.failedCheck);
  const ledgerApproval = approvalRequestSchema.safeParse(input.ledgerApproval);
  const ledgerApprovalReason = approvalFailureReasonSchema.safeParse(
    input.ledgerApprovalReason,
  );
  const [code, message] = interrupted
    ? (['CI_INTERRUPTED', 'CI検証は中断されました。'] as const)
    : progress.phase === 'receipt' &&
        !isNil(progress.environmentFailures) &&
        progress.environmentFailures.length > 0
      ? environmentStartFailure
      : phaseFailure[progress.phase];
  const attempt = env.GITHUB_RUN_ATTEMPT;
  const runId = env.GITHUB_RUN_ID;
  const workflow = ciWorkflowSchema.safeParse({
    runId: runId && /^[1-9][0-9]{0,19}$/u.test(runId) ? runId : undefined,
    attempt:
      attempt && /^[1-9][0-9]{0,15}$/u.test(attempt)
        ? Number(attempt)
        : undefined,
  });
  return {
    schemaVersion: 1 as const,
    status: 'failed' as const,
    job,
    code,
    message,
    ...progress,
    ...(surfaceReplay?.success ? { surfaceReplay: surfaceReplay.data } : {}),
    ...(failedCheck.success ? { failedCheck: failedCheck.data } : {}),
    ...(ledgerApproval.success ? { ledgerApproval: ledgerApproval.data } : {}),
    ...(ledgerApproval.success && ledgerApprovalReason.success
      ? { reason: ledgerApprovalReason.data }
      : {}),
    ...(workflow.success ? { workflow: workflow.data } : {}),
  };
};

export type { CiJob, CiProgress, CiProgressUpdate };
