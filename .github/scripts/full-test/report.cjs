// develop の全件テストの結果を Issue で知らせる（落ちたら1件にまとめ、通ったら閉じる）

const { isFinished, listFullTestRuns } = require('./runs.cjs');

const LABEL = '全件テスト失敗';
const MERGE_PATTERN = /^Merge pull request #(\d+) from /;

/** runs は新しい順。知らせるのは最新の結果だけで、古い run の流し直しでは動かさない。 */
const decideReport = ({ runId, runs, openIssue }) => {
  const latest = runs.find(isFinished);
  if (latest === undefined || latest.id !== runId) return { action: 'none' };
  const hasIssue = openIssue !== undefined;
  if (latest.conclusion === 'success')
    return { action: hasIssue ? 'close' : 'none', latest };
  return {
    action: hasIssue ? 'comment' : 'create',
    latest,
    lastSuccess: runs.find(
      (run) => isFinished(run) && run.conclusion === 'success',
    ),
  };
};

const listMergedPulls = async ({ github, context, base, head }) => {
  const commits = await github.paginate(
    github.rest.repos.compareCommitsWithBasehead,
    { ...context.repo, basehead: `${base}...${head}`, per_page: 100 },
    ({ data }) => data.commits,
  );
  return commits.flatMap(({ commit }) => {
    const match = MERGE_PATTERN.exec(commit.message);
    return match === null ? [] : [Number(match[1])];
  });
};

/** PR の題名は GitHub が番号から表示する。題名の文字列は載せない（@ での通知などを避ける）。 */
const describeFailure = ({ latest, lastSuccess, pulls, serverUrl, repo }) => {
  const lines = [
    `develop の全件テストが落ちました: ${latest.url}`,
    '',
    `- 落ちたコミット: ${latest.headSha}`,
  ];
  if (lastSuccess === undefined)
    lines.push('- 前に通った全件テストはありません');
  else
    lines.push(
      `- 前に通ったコミット: ${lastSuccess.headSha}`,
      `- その間の差分: ${serverUrl}/${repo.owner}/${repo.repo}/compare/${lastSuccess.headSha}...${latest.headSha}`,
    );
  if (pulls.length > 0)
    lines.push('', 'その間に入った PR:', ...pulls.map((n) => `- #${n}`));
  lines.push(
    '',
    '直すまで、このあとのコミットは本番に出せません。揺れと判断したときは、run の「Re-run all jobs」で流し直してください。通るとこの Issue は自動で閉じます。',
  );
  return lines.join('\n');
};

const ensureLabel = async ({ github, context }) => {
  try {
    await github.rest.issues.createLabel({
      ...context.repo,
      name: LABEL,
      color: 'b60205',
      description: 'develop の全件テストが落ちている（自動で付け外しする）',
    });
  } catch (error) {
    // 422 は既にあるとき
    if (error.status !== 422) throw error;
  }
};

/** 全件の run の中の最後の job から呼ぶ。自分の run はまだ終わっていないので、最終ゲートの結果を成否として使う。 */
const report = async ({ github, context, core, conclusion }) => {
  const { runId } = context;
  const runs = (await listFullTestRuns({ github, context })).map((run) =>
    run.id === runId ? { ...run, status: 'completed', conclusion } : run,
  );
  const { data: issues } = await github.rest.issues.listForRepo({
    ...context.repo,
    state: 'open',
    labels: LABEL,
  });
  const openIssue = issues[0];
  const { action, latest, lastSuccess } = decideReport({
    runId,
    runs,
    openIssue,
  });
  core.notice(`全件テストの Issue: ${action}`);
  if (action === 'none') return;

  if (action === 'close') {
    const issue = { ...context.repo, issue_number: openIssue.number };
    await github.rest.issues.createComment({
      ...issue,
      body: `全件テストが通ったので閉じます: ${latest.url}`,
    });
    await github.rest.issues.update({
      ...issue,
      state: 'closed',
      state_reason: 'completed',
    });
    return;
  }

  const pulls =
    lastSuccess === undefined
      ? []
      : await listMergedPulls({
          github,
          context,
          base: lastSuccess.headSha,
          head: latest.headSha,
        });
  const body = describeFailure({
    latest,
    lastSuccess,
    pulls,
    serverUrl: context.serverUrl,
    repo: context.repo,
  });
  if (action === 'comment') {
    await github.rest.issues.createComment({
      ...context.repo,
      issue_number: openIssue.number,
      body,
    });
    return;
  }
  await ensureLabel({ github, context });
  await github.rest.issues.create({
    ...context.repo,
    title: 'develop の全件テストが落ちている',
    labels: [LABEL],
    body,
  });
};

module.exports = { decideReport, describeFailure, listMergedPulls, report };
