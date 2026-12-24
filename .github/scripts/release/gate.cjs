// main に出してよい PR かを、テストを流し直さずに証拠で確かめる
//
// - 出す中身（PR の head）そのもので、全件テストが通っている
// - main とマージした結果の中身が head と同じ（main だけにある変更を消さない・混ぜない）

const { WORKFLOW } = require('../full-test/runs.cjs');

const HEAD_PATTERN = /^(?:release|hotfix)\//;

const findProblems = ({ headRef, isFork, fullTests, headTree, mergeTree }) => {
  // 向き先の間違いなら、ほかの条件を案内しても役に立たない。
  if (isFork || !HEAD_PATTERN.test(headRef))
    return [
      'main に出せるのは、このリポジトリの release/ か hotfix/ のブランチだけです。ふつうの変更は develop に向けてください。',
    ];
  const problems = [];
  // 流し直した結果は同じ run に上書きされるので、成功した run が1つあればよい。
  if (!fullTests.some((run) => run.conclusion === 'success'))
    problems.push(
      `このコミットで通った全件テストがありません。\`gh workflow run test.yml --ref ${headRef}\` で流し、通ってからこの検査を流し直してください。`,
    );
  if (headTree !== mergeTree)
    problems.push(
      headRef.startsWith('hotfix/')
        ? 'main に、このブランチへ入っていない変更があります。main を取り込み、全件テストを通し直してください。'
        : 'main に、このブランチへ入っていない変更があります（hotfix の戻し忘れなど）。main を develop に取り込む PR を入れ、全件テストが通ったコミットから release ブランチを切り直してください。',
    );
  return problems;
};

/**
 * main とのマージ結果は、イベントの時点のコミット（refs/pull/<番号>/merge）を使わずに作り直す。
 * 流し直した run は元のイベントと同じコミットを checkout するので、そのあと進んだ main を見落とすため。
 */
const checkRelease = async ({ github, context, core, exec }) => {
  const { head, base } = context.payload.pull_request;
  const git = async (args, options) => {
    const { stdout } = await exec.getExecOutput('git', args, {
      silent: true,
      ...options,
    });
    return stdout.trim();
  };
  await git(['fetch', '--no-tags', 'origin', base.ref]);
  // コンフリクトすると終了コードが1になり、出力が tree だけでなくなるので、head とは一致しない。
  const mergeTree = await git(
    ['merge-tree', '--write-tree', 'FETCH_HEAD', head.sha],
    { ignoreReturnCode: true },
  );
  const { data } = await github.rest.actions.listWorkflowRuns({
    ...context.repo,
    workflow_id: WORKFLOW,
    event: 'workflow_dispatch',
    head_sha: head.sha,
    per_page: 100,
  });
  const problems = findProblems({
    headRef: head.ref,
    isFork: head.repo?.full_name !== base.repo.full_name,
    fullTests: data.workflow_runs,
    headTree: await git(['rev-parse', '--verify', `${head.sha}^{tree}`]),
    mergeTree,
  });
  for (const problem of problems) core.error(problem);
  if (problems.length > 0)
    core.setFailed('main に出す条件を満たしていません。');
};

module.exports = { checkRelease, findProblems };
