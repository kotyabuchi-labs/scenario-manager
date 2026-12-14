// パイプラインの PR で CI（Test）が落ちたとき、Claude に直させる前後の処理（actions/github-script から呼び出す）
//
// - prepare: 直しにいくかを決める。古い commit の結果・人が引き取った PR・回数の上限を超えたものは扱わない
// - finish: Claude の結果を PR と issue に反映する。push が本当に起きたかは GitHub に問い合わせて確かめる
const {
  LABELS,
  STATE_LABELS,
  REPORT_MARKER,
  CI_FIX_MARKER,
} = require('./labels.cjs');

// 1つの PR で直しにいく（再実行を含む）回数の上限。超えたら人に渡す
const MAX_ATTEMPTS = 2;
const BRANCH_PATTERN = /^claude\/pipeline-issue-(\d+)-/;
const WORKFLOW_BOT = 'github-actions[bot]';

const labelNames = (issue) =>
  issue.labels.map((l) => (typeof l === 'string' ? l : l.name));

const setStateLabel = async ({ github, context, issueNumber, label }) => {
  const { data: issue } = await github.rest.issues.get({
    ...context.repo,
    issue_number: issueNumber,
  });
  const keep = labelNames(issue).filter((name) => !STATE_LABELS.includes(name));
  await github.rest.issues.setLabels({
    ...context.repo,
    issue_number: issueNumber,
    labels: [...keep, label],
  });
};

const comment = ({ github, context, number, body }) =>
  github.rest.issues.createComment({
    ...context.repo,
    issue_number: number,
    body,
  });

const handOver = async ({ github, context, issueNumber, prNumber, reason }) => {
  await setStateLabel({
    github,
    context,
    issueNumber,
    label: LABELS.NEEDS_INFO,
  });
  await comment({
    github,
    context,
    number: issueNumber,
    body: [
      REPORT_MARKER,
      `PR #${prNumber} の CI が通らないため「要確認」にしました。`,
      '',
      reason,
      '',
      'PR を確認し、直してほしい点は PR に `@claude` を付けてコメントしてください。',
    ].join('\n'),
  });
};

const prepare = async ({ github, context, core }) => {
  const run = context.payload.workflow_run;
  const match = BRANCH_PATTERN.exec(run.head_branch ?? '');
  if (match === null) {
    core.info(`パイプラインのブランチではありません: ${run.head_branch}`);
    return;
  }
  const issueNumber = Number(match[1]);

  const { data: pulls } = await github.rest.pulls.list({
    ...context.repo,
    state: 'open',
    head: `${context.repo.owner}:${run.head_branch}`,
  });
  const pr = pulls[0];
  if (pr === undefined) {
    core.info('開いている PR がありません');
    return;
  }
  if (pr.head.sha !== run.head_sha) {
    core.info('PR に新しい commit があるため、古い CI の結果は扱いません');
    return;
  }

  const { data: issue } = await github.rest.issues.get({
    ...context.repo,
    issue_number: issueNumber,
  });
  if (!labelNames(issue).includes(LABELS.REVIEWING)) {
    core.info(
      `issue #${issueNumber} が「${LABELS.REVIEWING}」ではないため扱いません`,
    );
    return;
  }

  const comments = await github.paginate(github.rest.issues.listComments, {
    ...context.repo,
    issue_number: pr.number,
    per_page: 100,
  });
  const attempts = comments.filter(
    (c) => c.user?.login === WORKFLOW_BOT && c.body?.includes(CI_FIX_MARKER),
  ).length;
  if (attempts >= MAX_ATTEMPTS) {
    await handOver({
      github,
      context,
      issueNumber,
      prNumber: pr.number,
      reason: `Claude が ${MAX_ATTEMPTS} 回直しにいっても CI が通りませんでした。最後の CI: ${run.html_url}`,
    });
    return;
  }

  const jobs = await github.paginate(
    github.rest.actions.listJobsForWorkflowRun,
    { ...context.repo, run_id: run.id, per_page: 100 },
  );
  const failedJobs = jobs
    .filter((job) => job.conclusion === 'failure')
    .map((job) => job.name);

  core.setOutput('pr_number', String(pr.number));
  core.setOutput('issue_number', String(issueNumber));
  core.setOutput('attempt', String(attempts + 1));
  core.setOutput('failed_jobs', failedJobs.join(', ') || '不明');
};

const parseOutput = (raw) => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
};

const finish = async ({
  github,
  context,
  prNumber,
  issueNumber,
  attempt,
  rawOutput,
  runUrl,
}) => {
  const run = context.payload.workflow_run;
  const output = parseOutput(rawOutput);
  const summary =
    typeof output.summary === 'string' && output.summary.trim() !== ''
      ? output.summary.trim()
      : '（要約なし）';
  const { data: branch } = await github.rest.repos.getBranch({
    ...context.repo,
    branch: run.head_branch,
  });
  const pushed = branch.commit.sha !== run.head_sha;
  const header = (what) =>
    [
      CI_FIX_MARKER,
      `### ${what}（${attempt}/${MAX_ATTEMPTS} 回目）`,
      '',
      summary,
      '',
      `失敗した CI: ${run.html_url}`,
      `対応した実行: ${runUrl}`,
    ].join('\n');

  if (output.status === 'fixed' && pushed) {
    await comment({
      github,
      context,
      number: prNumber,
      body: header('CI の失敗を直しました'),
    });
    return;
  }

  if (output.status === 'flaky' && !pushed) {
    await comment({
      github,
      context,
      number: prNumber,
      body: header('コードの問題ではないと判断し、CI を流し直しました'),
    });
    // 失敗したジョブだけの再実行では、同じ実行のアーティファクトがそろわず E2E の集計が落ちる
    await github.rest.actions.reRunWorkflow({
      ...context.repo,
      run_id: run.id,
    });
    return;
  }

  await comment({
    github,
    context,
    number: prNumber,
    body: header('CI の失敗を直せませんでした'),
  });
  await handOver({
    github,
    context,
    issueNumber,
    prNumber,
    reason: `Claude が CI の失敗を直せませんでした。PR のコメントに経緯があります。対応した実行: ${runUrl}`,
  });
};

module.exports = { prepare, finish };
