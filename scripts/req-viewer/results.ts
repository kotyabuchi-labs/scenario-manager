import { isNil } from 'ramda';
import { z } from 'zod';

import { parseArtifact, readArtifact } from '../e2e/ledgerArtifacts';
import { executionKey } from '../e2e/ledgerIdentity';
import { verificationTestKey } from '../e2e/verificationPlan';
import { digestVerificationPlan } from '../e2e/verificationPlanDigest';
import { loadVerificationArtifacts } from '../e2e/verificationReceipt';
import { verificationReceiptSchema } from '../e2e/verificationReceiptSchema';
import {
  verificationContextSchema,
  verificationPlanSchema,
  verificationReportSchema,
} from '../e2e/verificationSchema';
import { cleanPass } from '../e2e/verifyResults';

import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

import type { LedgerCase } from '../../e2e/ledger/schema';
import type { VerificationReceipt } from '../e2e/verificationReceiptSchema';
import type { VerificationPlan } from '../e2e/verificationSchema';

type Outcome = '成功' | '失敗' | '未実行' | '記録なし' | '判定不能';
export const summarizeRun = (results: Outcome[]): Outcome => {
  if (results.includes('失敗')) return '失敗';
  if (!results.length || results.every((r) => r === '記録なし'))
    return '記録なし';
  if (results.every((r) => r === '成功')) return '成功';
  if (results.every((r) => r === '未実行')) return '未実行';
  return '判定不能';
};

// Vitest JSON のうち、照合に使う項目だけを読む。エラー本文は公開しない。
const unitSchema = z.object({
  testResults: z.array(
    z.object({
      name: z.string(),
      assertionResults: z.array(
        z.object({
          title: z.string(),
          status: z.string(),
          location: z.object({ line: z.number() }).nullish(),
        }),
      ),
    }),
  ),
});
type UnitRef = { file: string; line: number; title: string };
export const unitResults = (root: string, input: unknown) => {
  const runs = new Map<
    string,
    { line?: number | undefined; status: string }[]
  >();
  const key = (file: string, title: string) => JSON.stringify([file, title]);
  for (const suite of unitSchema.parse(input).testResults) {
    const file = relative(root, resolve(root, suite.name)).replaceAll(
      '\\',
      '/',
    );
    for (const test of suite.assertionResults) {
      const id = key(file, test.title);
      const entries = runs.get(id) ?? [];
      entries.push({ line: test.location?.line, status: test.status });
      runs.set(id, entries);
    }
  }
  return (test: UnitRef): Outcome => {
    const hits = (runs.get(key(test.file, test.title)) ?? []).filter(
      (r) => isNil(r.line) || r.line === test.line,
    );
    if (!hits.length) return '記録なし';
    if (hits.length !== 1) return '判定不能';
    const status = hits[0]?.status;
    if (status === 'passed') return '成功';
    if (status === 'failed') return '失敗';
    return ['skipped', 'pending', 'todo'].includes(status ?? '')
      ? '未実行'
      : '判定不能';
  };
};

const bindingKey = (
  caseId: string,
  execution: LedgerCase['executions'][number],
  binding: string,
) => JSON.stringify([caseId, executionKey(execution), binding]);

// 部分実行で選ばれなかった project・variant・binding を成功に含めない。
export const caseResults = (
  plan: VerificationPlan,
  receipt: VerificationReceipt,
) => {
  const runs = new Map<string, Outcome[]>();
  const selected = new Map(plan.requirements.map((r) => [r.key, r]));
  for (const stage of receipt.execution?.stages ?? []) {
    const report = verificationReportSchema.safeParse(stage.report);
    if (!report.success) continue;
    const { context, profile, tests } = report.data;
    if (
      context.verificationId !== receipt.verificationId ||
      context.stageId !== stage.context.stageId ||
      context.inputDigest !== receipt.inputDigestBefore ||
      context.selectionDigest !== receipt.selectionDigest
    )
      continue;
    for (const test of tests) {
      const key = verificationTestKey(profile, test);
      const item = selected.get(key);
      if (
        !item?.claim ||
        !item.execution ||
        item.profile !== profile ||
        item.claim.variant !== item.execution.variant ||
        !stage.requiredKeys.includes(key) ||
        item.test.file !== test.file ||
        item.test.line !== test.line
      )
        continue;
      const id = bindingKey(
        item.claim.caseId,
        item.execution,
        item.claim.binding,
      );
      const failed = test.results.some(
        (a) => a.status === 'failed' || a.status === 'timedOut',
      );
      const skipped =
        test.results.length === 0 ||
        test.results.every((a) => a.status === 'skipped');
      const result: Outcome = failed
        ? '失敗'
        : skipped
          ? '未実行'
          : cleanPass(test) && receipt.status === 'passed'
            ? '成功'
            : '判定不能';
      const entries = runs.get(id) ?? [];
      entries.push(result);
      runs.set(id, entries);
    }
  }
  return (
    item: Pick<LedgerCase, 'caseId' | 'executions' | 'testBindings'>,
    variants?: string[],
  ) => {
    const executions = item.executions.filter(
      (e) => !variants || variants.includes(e.variant),
    );
    if (variants?.some((v) => !executions.some((e) => e.variant === v)))
      return '判定不能';
    return summarizeRun(
      executions.flatMap((e) =>
        item.testBindings.map((binding) =>
          summarizeRun(runs.get(bindingKey(item.caseId, e, binding)) ?? []),
        ),
      ),
    );
  };
};

const readCases = (root: string, run: string) => {
  const id = verificationContextSchema.shape.verificationId.parse(run);
  const artifact = (name: string) =>
    parseArtifact(
      readArtifact(root, `test-results/verification/${id}/${name}.json`),
      name,
    );
  const receipt = verificationReceiptSchema.parse(artifact('receipt'));
  if (receipt.status === 'passed') {
    const validated = loadVerificationArtifacts(root, id);
    return caseResults(validated.plan, validated.receipt);
  }
  const plan = verificationPlanSchema.parse(artifact('plan'));
  if (
    receipt.verificationId !== id ||
    receipt.selectionDigest !== digestVerificationPlan(plan)
  )
    throw new Error('指定した検証 ID と実行計画が一致しません');
  return caseResults(plan, receipt);
};

export const readResults = (
  root: string,
  unitFile?: string,
  verificationId?: string,
) => ({
  unit: unitFile
    ? unitResults(root, JSON.parse(readFileSync(unitFile, 'utf8')))
    : () => '記録なし' as const,
  scenario: verificationId
    ? readCases(root, verificationId)
    : () => '記録なし' as const,
});

export type { Outcome };
