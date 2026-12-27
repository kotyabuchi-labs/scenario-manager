import { z } from 'zod';

import { CRITERIA_ID, CRITERIA_REFERENCE } from '../../scripts/e2e/criteria';

const text = z.string().trim().min(1);
export const id = text.regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/);
export const layerSchema = z.enum(['browser', 'storybook', 'integration']);
export const aspectSchema = z.enum([
  'render',
  'response',
  'persist',
  'authorization',
  'validation',
  'rls',
  'atomicity',
  'error-feedback',
]);
export const runtimeSchema = z.enum([
  'next-production',
  'storybook',
  'vitest-node',
  'cloudflare-workers',
]);
/**
 * 実行条件で、利用者（actor）がテストの中で受け持つ役割。actor は fixture の利用者の種類
 * （e2e/ledger/fixtures.json の actors。creator-only など）で、role はその利用者がこのテストで何をするか。
 */
export const ACTOR_ROLES = [
  // 確かめる操作を行う利用者。ブラウザか利用者の JWT で、その人として操作する。
  // integration と isolated の case には必ず1人いる
  'operator',
  // operator のほかに、同じテストの中で操作する利用者。operator の操作と続けて・同時に行う操作や、
  // 前提を変える操作（GM が同じ日に2回目を促す、プレイヤーがキャラシを外す）をする
  'co-operator',
  // 操作せず、operator の操作の結果がこの利用者の画面にも出ることを確かめるために見る利用者
  'observer',
  // 操作も確認もせず、公開ページを開くだけの利用者（旧 app の表示の確認。未ログインなど）
  'visitor',
  // RPC の引数で「この利用者として操作する」と名乗られる利用者。実際に呼ぶ operator と違えば拒否されることを確かめる
  'claimed-actor',
] as const;
export const actorRoleSchema = z.enum(ACTOR_ROLES);
export type ActorRole = z.infer<typeof actorRoleSchema>;
export const actorBindingSchema = z.strictObject({
  role: actorRoleSchema,
  actor: id,
});
export const executionSchema = z.strictObject({
  profile: id,
  project: z.string(),
  runtime: runtimeSchema,
  variant: id,
  actorBindings: z.array(actorBindingSchema),
});
export const profileSchema = z.strictObject({
  id,
  layer: layerSchema,
  executions: z
    .array(
      z.strictObject({
        project: z.string(),
        runtime: runtimeSchema,
      }),
    )
    .min(1),
});
export const fixtureSchema = z.strictObject({ id, actors: z.array(id) });
export const requirementSchema = z.strictObject({
  aspect: aspectSchema,
  layers: z.array(layerSchema).min(1),
  expectation: text,
  basis: z.array(text).min(1),
  executions: z.array(executionSchema).min(1),
});
export const contractSchema = z.strictObject({
  target: text,
  classification: z.enum(['read', 'write', 'support']),
  requirements: z.array(requirementSchema).min(1),
  notApplicable: z.array(
    z.strictObject({
      aspect: aspectSchema,
      reason: text,
      reference: text,
    }),
  ),
});
export const checkSchema = z.strictObject({
  target: text,
  aspect: aspectSchema,
  layer: layerSchema,
});
export const caseSchema = z.strictObject({
  caseId: id,
  title: text,
  status: z.enum(['planned', 'implemented']),
  layer: layerSchema,
  fixture: id,
  roles: z.array(actorRoleSchema),
  checks: z.array(checkSchema).min(1),
  executions: z.array(executionSchema).min(1),
  testBindings: z.array(id).min(1),
  executionGroup: id.optional(),
  /** full-only は長い通しの case。develop 向けの PR では、spec 自体を変えたときと全件に広がったときだけ流す。 */
  selection: z.literal('full-only').optional(),
  satisfies: z.array(z.string().regex(CRITERIA_REFERENCE)).optional(),
});
export const scenarioSchema = z.strictObject({
  scenarioId: id,
  title: text,
  cases: z.array(caseSchema).min(1),
});
export const executionGroupSchema = z.strictObject({
  id,
  caseIds: z.array(id).min(1),
  dependsOn: z.array(id),
});
// 未知の次元はnullで明示し、位置・理由・statusを不足identityに含めない。
export const deficiencySchema = z.strictObject({
  target: text,
  aspect: z.union([aspectSchema, z.literal('contract')]),
  layer: layerSchema.nullable(),
  caseId: id.nullable(),
  variant: id.nullable(),
  actorBindings: z.array(actorBindingSchema).nullable(),
  profile: id.nullable(),
  project: z.string().nullable(),
  runtime: runtimeSchema.nullable(),
});
export const exceptionSchema = z.strictObject({
  id,
  deficiency: deficiencySchema,
  reason: text,
  tracker: text,
  reviewCondition: text,
});
export const ledgerSchema = z.strictObject({
  schemaVersion: z.literal(1),
  profiles: z.array(profileSchema),
  fixtures: z.array(fixtureSchema),
  contracts: z.array(contractSchema),
  scenarios: z.array(scenarioSchema),
  executionGroups: z.array(executionGroupSchema),
  exceptions: z.array(exceptionSchema),
});
const judgementReasonSchema = z.strictObject({ reason: text, reference: text });
/** 条件を確かめた証拠。case は実行条件（variant）まで絞り、unit は meta.commonEvidence の ID を指す。 */
export const commonEvidenceSchema = z.union([
  z.strictObject({ case: id, variants: z.array(id).min(1) }),
  z.strictObject({ unit: id }),
]);
/** 共通要件（scope を持つ criteria）を、入口ごとに判定した結果と証拠。 */
export const commonTargetSchema = z.union([
  z.strictObject({ target: text, exempt: judgementReasonSchema }),
  z.strictObject({
    target: text,
    criteria: z
      .array(
        z.union([
          z.strictObject({
            id: z.string().regex(CRITERIA_ID),
            notApplicable: judgementReasonSchema,
          }),
          // 空の conditions は「当てはまるが、確かめる条件をまだ決めていない」を表す。
          z.strictObject({
            id: z.string().regex(CRITERIA_ID),
            conditions: z.array(
              z.strictObject({
                id,
                expectation: text,
                evidence: z.array(commonEvidenceSchema),
              }),
            ),
          }),
        ]),
      )
      .min(1),
  }),
]);
// Batch 5のrunner登録をこの境界へ変換する。fixtureの成功証拠ではない。
export const registrationSchema = z.strictObject({
  testId: text,
  caseId: id,
  binding: id,
  layer: layerSchema,
  execution: executionSchema,
  repeatEachIndex: z.number().int().nonnegative().default(0),
  repeatEach: z.number().int().positive().default(1),
});
export const ledgerIssueSchema = z.strictObject({
  code: text,
  subject: text,
  message: text,
});

type Ledger = z.infer<typeof ledgerSchema>;
type LedgerCase = z.infer<typeof caseSchema>;
type Contract = z.infer<typeof contractSchema>;
type Requirement = z.infer<typeof requirementSchema>;
type Execution = z.infer<typeof executionSchema>;
type Deficiency = z.infer<typeof deficiencySchema>;
type Registration = z.infer<typeof registrationSchema>;
type LedgerIssue = z.infer<typeof ledgerIssueSchema>;
type Aspect = z.infer<typeof aspectSchema>;
type Layer = z.infer<typeof layerSchema>;
type CommonTarget = z.infer<typeof commonTargetSchema>;
export type {
  Ledger,
  LedgerCase,
  Contract,
  Requirement,
  Execution,
  Deficiency,
  Registration,
  LedgerIssue,
  Aspect,
  Layer,
  CommonTarget,
};
