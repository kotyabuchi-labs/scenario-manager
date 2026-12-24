// develop の全件テスト（test.yml を workflow_dispatch で起動した run）の一覧を読む
//
// 全件は workflow_dispatch だけで流すので、run の成否がそのまま「その SHA で全件が通ったか」になる。

const WORKFLOW = 'test.yml';
const BRANCH = 'develop';

/** 新しい順の run。1ページ（100件）で、6時間おきなら25日分ある。 */
const listFullTestRuns = async ({ github, context }) => {
  const { data } = await github.rest.actions.listWorkflowRuns({
    ...context.repo,
    workflow_id: WORKFLOW,
    event: 'workflow_dispatch',
    branch: BRANCH,
    per_page: 100,
  });
  return data.workflow_runs.map((run) => ({
    id: run.id,
    headSha: run.head_sha,
    status: run.status,
    conclusion: run.conclusion,
    createdAt: run.created_at,
    url: run.html_url,
  }));
};

/** 途中で止めた run は、何も確かめていないので数えない。 */
const isFinished = (run) =>
  run.status === 'completed' && run.conclusion !== 'cancelled';

module.exports = { BRANCH, WORKFLOW, isFinished, listFullTestRuns };
