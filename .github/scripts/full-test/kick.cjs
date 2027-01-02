// 全件テストを流す時期かを判定し、時期なら test.yml を起動する
//
// cron は遅れたり抜けたりするので、develop への push のたびと1時間おきの両方から呼ぶ。
// cron は develop でしか動かない。ほかのブランチは、見送ると次に判定する機会が無いので、push のたびに必ず流す。

const {
  WORKFLOW,
  currentBranch,
  isFinished,
  listFullTestRuns,
} = require('./runs.cjs');

const HOUR_MS = 60 * 60 * 1000;
const INTERVAL_MS = 6 * HOUR_MS;
// 起動した run が一覧に出るまでの待ち時間の上限
const APPEAR_ATTEMPTS = 12;
const APPEAR_WAIT_MS = 5000;

/** runs は新しい順。 */
const decideKick = ({ branch, head, runs, now }) => {
  if (branch !== 'develop')
    return { isDue: true, reason: `${branch} は push のたびに流す` };
  if (runs.some((run) => run.status !== 'completed'))
    return { isDue: false, reason: '全件テストが実行中' };
  const previous = runs.find(isFinished);
  if (previous === undefined)
    return { isDue: true, reason: '前回の全件テストが無い' };
  // 落ちた SHA も流し直さない。揺れと判断したときは人が run を流し直す。
  if (previous.headSha === head)
    return { isDue: false, reason: '前回の全件テストから変更が無い' };
  if (now - Date.parse(previous.createdAt) < INTERVAL_MS)
    return { isDue: false, reason: '前回の開始から6時間たっていない' };
  return { isDue: true, reason: '変更があり、前回の開始から6時間たった' };
};

const kick = async ({
  github,
  context,
  core,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) => {
  const branch = currentBranch(context);
  const { data } = await github.rest.repos.getBranch({
    ...context.repo,
    branch,
  });
  const runs = await listFullTestRuns({ github, context });
  const { isDue, reason } = decideKick({
    branch,
    head: data.commit.sha,
    runs,
    now: Date.now(),
  });
  core.notice(`${isDue ? '全件テストを起動する' : '起動しない'}: ${reason}`);
  if (!isDue) return;

  await github.rest.actions.createWorkflowDispatch({
    ...context.repo,
    workflow_id: WORKFLOW,
    ref: branch,
  });
  // 一覧に出る前に次の判定が走ると二重に起動するので、出るまでこの job（concurrency）を空けない。
  const known = new Set(runs.map(({ id }) => id));
  for (let attempt = 0; attempt < APPEAR_ATTEMPTS; attempt += 1) {
    await wait(APPEAR_WAIT_MS);
    const current = await listFullTestRuns({ github, context });
    if (current.some(({ id }) => !known.has(id))) return;
  }
  core.setFailed(
    '起動した全件テストが一覧に出ません。Actions を確かめてください。',
  );
};

module.exports = { decideKick, kick };
