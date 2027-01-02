import { z } from 'zod';

import { gitShaSchema } from './gitObjects';

const repository = z
  .string()
  .regex(/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i)
  .toLowerCase();
const pullRef = z.string().regex(/^refs\/pull\/[1-9]\d*\/merge$/);
// マージキューが組ごとに作る一時ブランチ（gh-readonly-queue/develop/pr-<番号>-<PRのhead>）。
const mergeGroupRef = z
  .string()
  .regex(
    /^refs\/heads\/gh-readonly-queue\/develop\/pr-[1-9]\d*-[0-9a-f]{40}(?:[0-9a-f]{24})?$/,
  );
const gitRef = z
  .string()
  .refine(
    (value) =>
      !/[~^:?*[\]\\\s\p{Cc}]/u.test(value) &&
      !value.includes('..') &&
      !value.includes('@{') &&
      !value.endsWith('.') &&
      value
        .split('/')
        .every(
          (part) => part && !part.startsWith('.') && !part.endsWith('.lock'),
        ),
  );
export const githubDispatchRefSchema = gitRef.refine((value) =>
  /^refs\/(heads|tags)\//.test(value),
);
const repoPayload = z.object({ full_name: repository });
const comparison = z.strictObject({
  kind: z.literal('comparison'),
  sha: gitShaSchema,
});
const self = z.strictObject({ kind: z.literal('self'), sha: gitShaSchema });

export const githubEventContextSchema = z.object({
  sha: gitShaSchema,
  ref: z.string(),
  repository,
});

export const githubPullRequestSchema = z.object({
  number: z.number().int().positive().safe(),
  pull_request: z.object({
    base: z.object({
      sha: gitShaSchema,
      // vite-hono は、Vite + Hono への移行の PR を集める大元のブランチ。
      ref: z.enum(['develop', 'vite-hono']),
      repo: repoPayload,
    }),
    head: z.object({ sha: gitShaSchema }),
  }),
});

export const githubMergeGroupSchema = z.object({
  merge_group: z.object({
    head_sha: gitShaSchema,
    head_ref: mergeGroupRef,
    base_sha: gitShaSchema,
    base_ref: z.literal('refs/heads/develop'),
  }),
  repository: repoPayload,
});

const policyCommon = {
  schemaVersion: z.literal(1),
  repository,
  head: gitShaSchema,
};

export const githubEventPolicySchema = z
  .discriminatedUnion('event', [
    z.strictObject({
      ...policyCommon,
      event: z.literal('pull_request'),
      eventRef: pullRef,
      staticBase: comparison,
      impactBase: gitShaSchema,
      // 関係を判断できない分は、6時間ごとの全件に回す。
      execution: z.literal('direct-plus-smoke'),
    }),
    z.strictObject({
      ...policyCommon,
      event: z.literal('merge_group'),
      eventRef: mergeGroupRef,
      staticBase: comparison,
      impactBase: z.null(),
      // キューは台帳・lint・型・道具のテストだけを確かめ、全件は6時間ごとの実行に任せる。
      execution: z.literal('static-only'),
    }),
    z.strictObject({
      ...policyCommon,
      event: z.literal('workflow_dispatch'),
      eventRef: githubDispatchRefSchema,
      staticBase: self,
      impactBase: z.null(),
      execution: z.literal('full-required'),
    }),
  ])
  .superRefine((policy, context) => {
    const { head, staticBase, impactBase } = policy;
    const base = staticBase.sha;
    if (
      /^0+$/.test(head) ||
      head.length !== base.length ||
      (impactBase !== null &&
        (head.length !== impactBase.length || /^0+$/.test(impactBase))) ||
      (staticBase.kind === 'self' && head !== base) ||
      (staticBase.kind === 'comparison' && /^0+$/.test(base))
    )
      context.addIssue({
        code: 'custom',
        message: 'GitHubイベントの比較SHAが不正です',
      });
  });

type GithubEventPolicy = z.infer<typeof githubEventPolicySchema>;

/** 差分を選ばず、計画を全件で組み立てる実行方針か。static-only で流さないことは分割の側で決める。 */
export const isFullPlanExecution = (
  execution: GithubEventPolicy['execution'] | undefined,
) => execution === 'full-required' || execution === 'static-only';

export type { GithubEventPolicy };
