import { isNil } from 'ramda';
import { z } from 'zod';

import { ciPartitionManifestSchema } from './ciPartitionSchema';
import { githubMergeGroupSchema } from './githubEventSchema';
import { gitRead } from './gitObjects';

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** 再利用の判断に使う計画の項目。ほかの項目は PR の CI の集約が照合済み。 */
const reusableManifestSchema = ciPartitionManifestSchema
  .pick({
    workflow: true,
    eventPolicy: true,
    fullPlanDigest: true,
    effectivePlanDigest: true,
  })
  .loose();

type MergeQueueReuseInput = {
  repository: string;
  /** 組の親（merge_group.base_sha）。 */
  baseSha: string;
  /** キューが作った組のコミット。 */
  head: { sha: string; parents: readonly string[]; tree: string };
  /** 組の第2親（PR の head）の tree。第2親が無ければ null。 */
  mergedTree: string | null;
  /** PR の head で成功した Test workflow の run。無ければ null。 */
  prRun: { runId: string; attempt: number } | null;
  /** その run の planner が書いた計画（manifest.json）。 */
  manifest: unknown;
};

type MergeQueueReuseReason =
  | 'NOT_MERGE_ONTO_BASE'
  | 'TREE_DIFFERS'
  | 'NO_SUCCESSFUL_PR_RUN'
  | 'MANIFEST_INVALID'
  | 'MANIFEST_MISMATCH'
  | 'STATIC_BASE_DIFFERS'
  | 'PR_RAN_SELECTION';

type MergeQueueReuseDecision =
  | { reuse: true; prHead: string; runId: string; attempt: number }
  | { reuse: false; reason: MergeQueueReuseReason };

const skip = (reason: MergeQueueReuseReason): MergeQueueReuseDecision => ({
  reuse: false,
  reason,
});

/**
 * マージキューの組が、PR の CI で既に全件を通ったものと同じ検査になるかを判断する。
 *
 * PR の CI は通常、変更に関係する登録だけを流す。キューの全件と同じになるのは、
 * 組の中身（tree）が PR の head と同じで、PR の CI が組の親を比較元にして全件を流したときだけ。
 * そのときに限り、キューの重い検査を省いて PR の CI の結果を使う。
 */
export const decideMergeQueueReuse = (
  input: MergeQueueReuseInput,
): MergeQueueReuseDecision => {
  const [first, merged] = input.head.parents;
  if (
    input.head.parents.length !== 2 ||
    first !== input.baseSha ||
    isNil(merged)
  )
    return skip('NOT_MERGE_ONTO_BASE');
  if (input.mergedTree !== input.head.tree) return skip('TREE_DIFFERS');
  if (isNil(input.prRun)) return skip('NO_SUCCESSFUL_PR_RUN');
  const parsed = reusableManifestSchema.safeParse(input.manifest);
  if (!parsed.success) return skip('MANIFEST_INVALID');
  const { workflow, eventPolicy, fullPlanDigest, effectivePlanDigest } =
    parsed.data;
  if (
    workflow.runId !== input.prRun.runId ||
    workflow.attempt !== input.prRun.attempt ||
    eventPolicy.event !== 'pull_request' ||
    eventPolicy.head !== merged ||
    eventPolicy.repository !== input.repository.toLowerCase()
  )
    return skip('MANIFEST_MISMATCH');
  // 比較元が組の親と同じなら、台帳の静的検査と移行記録の引き方もキューと同じになる。
  if (eventPolicy.staticBase.sha !== input.baseSha)
    return skip('STATIC_BASE_DIFFERS');
  if (effectivePlanDigest !== fullPlanDigest) return skip('PR_RAN_SELECTION');
  return {
    reuse: true,
    prHead: merged,
    runId: input.prRun.runId,
    attempt: input.prRun.attempt,
  };
};

const REASON_MESSAGES: Record<MergeQueueReuseReason, string> = {
  NOT_MERGE_ONTO_BASE: '組が組の親へのマージコミットではありません',
  TREE_DIFFERS:
    '組の中身が PR の head と違います（前に別の PR がある、または最新の main を取り込んでいない）',
  NO_SUCCESSFUL_PR_RUN: 'PR の head で成功した CI がありません',
  MANIFEST_INVALID: 'PR の CI の計画を読めません',
  MANIFEST_MISMATCH:
    'PR の CI の計画が、その run・PR の head のものではありません',
  STATIC_BASE_DIFFERS: 'PR の CI の比較元が組の親と違います',
  PR_RAN_SELECTION: 'PR の CI は差分で絞った実行でした',
};

const optionalEnvSchema = z
  .string()
  .optional()
  .transform((value) => (value === '' ? undefined : value));

const cliEnvSchema = z.object({
  GITHUB_EVENT_PATH: z.string().min(1),
  GITHUB_REPOSITORY: z.string().min(1),
  GITHUB_OUTPUT: z.string().min(1),
  PR_RUN_ID: optionalEnvSchema,
  PR_RUN_ATTEMPT: optionalEnvSchema,
  PR_MANIFEST_PATH: optionalEnvSchema,
});

const readText = (root: string, args: string[]) =>
  gitRead(root, args).toString('utf8').trim();

const readManifest = (path: string | undefined): unknown => {
  if (isNil(path) || !existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
};

/**
 * merge_group の CI で、重い検査を省くかを GITHUB_OUTPUT の `reuse` に書く。
 * 判断できないときは省かない（全件を流す）側に倒す。
 */
export const runMergeQueueReuseCli = (
  root: string,
  env: NodeJS.ProcessEnv,
  write: (text: string) => void,
) => {
  const parsedEnv = cliEnvSchema.parse(env);
  const output = (reuse: boolean) =>
    appendFileSync(parsedEnv.GITHUB_OUTPUT, `reuse=${reuse}\n`);
  try {
    const event = githubMergeGroupSchema.parse(
      JSON.parse(readFileSync(parsedEnv.GITHUB_EVENT_PATH, 'utf8')),
    );
    const head = event.merge_group.head_sha;
    const parents = readText(root, [
      'rev-list',
      '--parents',
      '--max-count=1',
      head,
    ])
      .split(/\s+/)
      .slice(1);
    const merged = parents[1];
    const runId = parsedEnv.PR_RUN_ID;
    const attempt = Number(parsedEnv.PR_RUN_ATTEMPT);
    const decision = decideMergeQueueReuse({
      repository: parsedEnv.GITHUB_REPOSITORY,
      baseSha: event.merge_group.base_sha,
      head: {
        sha: head,
        parents,
        tree: readText(root, ['rev-parse', `${head}^{tree}`]),
      },
      mergedTree: isNil(merged)
        ? null
        : readText(root, ['rev-parse', `${merged}^{tree}`]),
      prRun:
        isNil(runId) || !Number.isSafeInteger(attempt) || attempt < 1
          ? null
          : { runId, attempt },
      manifest: readManifest(parsedEnv.PR_MANIFEST_PATH),
    });
    if (decision.reuse)
      write(
        `PR の head ${decision.prHead} の CI（run ${decision.runId} attempt ${decision.attempt}）が同じ中身・同じ比較元で全件を通っているため、キューの検査を省きます。\n`,
      );
    else
      write(
        `キューで全件を流します: ${REASON_MESSAGES[decision.reason]}（${decision.reason}）\n`,
      );
    output(decision.reuse);
  } catch (error) {
    write(
      `再利用を判断できないため、キューで全件を流します: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    output(false);
  }
  return 0;
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = runMergeQueueReuseCli(process.cwd(), process.env, (text) =>
    process.stdout.write(text),
  );
}

export type { MergeQueueReuseDecision, MergeQueueReuseInput };
