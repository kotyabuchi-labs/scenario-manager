// 次に Claude が取り組む issue を1件選ぶ（actions/github-script から呼び出す）
//
// 選び方:
// 1. 「承認済み」の issue（実装）を「起票」の issue（調査）より先に処理する
// 2. 同じ段階の中では priority:high → mid → low → なし の順、同じ優先度なら古い順
// 3. その段階ラベルを付けたのが書き込み権限のあるユーザーでなければ対象外にする
//    （公開リポジトリなので、権限のない人が付けたラベルでは動かさない）
// 4. 前提の issue / PR が片付いていなければ後回しにし、「前提待ち」を付ける
const {
  LABELS,
  PRIORITY_ORDER,
  WAITING_LABEL,
  WAITING_MARKER,
} = require('./labels.cjs');
const { findUnresolvedPrerequisites } = require('./prerequisites.cjs');

const WRITE_PERMISSIONS = new Set(['admin', 'maintain', 'write']);

const STAGES = [
  { label: LABELS.APPROVED, stage: 'implement' },
  { label: LABELS.DRAFT, stage: 'investigate' },
];

const priorityRank = (issue) => {
  const names = issue.labels.map((l) => (typeof l === 'string' ? l : l.name));
  const index = PRIORITY_ORDER.findIndex((p) => names.includes(p));
  return index === -1 ? PRIORITY_ORDER.length : index;
};

const hasWritePermission = async ({ github, context, login }) => {
  try {
    const { data } = await github.rest.repos.getCollaboratorPermissionLevel({
      ...context.repo,
      username: login,
    });
    return WRITE_PERMISSIONS.has(data.permission);
  } catch {
    return false;
  }
};

// ラベルを最後に付けたユーザーを timeline から探す
const findLabeler = async ({ github, context, issueNumber, label }) => {
  const events = await github.paginate(
    github.rest.issues.listEventsForTimeline,
    {
      ...context.repo,
      issue_number: issueNumber,
      per_page: 100,
    },
  );
  const labeled = events.filter(
    (e) => e.event === 'labeled' && e.label?.name === label,
  );
  return labeled.at(-1)?.actor ?? null;
};

const isTrustedLabel = async ({
  github,
  context,
  core,
  issueNumber,
  label,
}) => {
  const actor = await findLabeler({ github, context, issueNumber, label });
  if (actor === null) {
    core.info(
      `#${issueNumber}: 「${label}」を付けた人が見つからないため対象外`,
    );
    return false;
  }
  if (actor.type !== 'User') {
    core.info(
      `#${issueNumber}: 「${label}」を付けたのが人間のアカウントではないため対象外 (${actor.login})`,
    );
    return false;
  }
  const ok = await hasWritePermission({ github, context, login: actor.login });
  if (!ok) {
    core.info(
      `#${issueNumber}: 「${label}」を付けた ${actor.login} に書き込み権限がないため対象外`,
    );
  }
  return ok;
};

const hasLabel = (issue, name) =>
  issue.labels.some((l) => (typeof l === 'string' ? l : l.name) === name);

// 前提待ちの印を付け外しする。付けるときだけ、何を待っているかをコメントする
const syncWaitingLabel = async ({
  github,
  context,
  core,
  issue,
  unresolved,
}) => {
  const waiting = hasLabel(issue, WAITING_LABEL);

  if (unresolved.length === 0) {
    if (waiting) {
      await github.rest.issues.removeLabel({
        ...context.repo,
        issue_number: issue.number,
        name: WAITING_LABEL,
      });
      core.info(
        `#${issue.number}: 前提が片付いたので「${WAITING_LABEL}」を外しました`,
      );
    }
    return;
  }

  core.info(
    `#${issue.number}: 前提が未解決のため後回し (${unresolved.map((u) => u.ref).join(', ')})`,
  );
  if (waiting) return;

  await github.rest.issues.addLabels({
    ...context.repo,
    issue_number: issue.number,
    labels: [WAITING_LABEL],
  });
  await github.rest.issues.createComment({
    ...context.repo,
    issue_number: issue.number,
    body: [
      WAITING_MARKER,
      '### 前提が片付くまで待ちます',
      '',
      ...unresolved.map((u) => `- ${u.ref}: ${u.reason}`),
      '',
      `すべて片付くと「${WAITING_LABEL}」が外れ、自動で順番に入ります。前提が要らなくなった場合は、本文の「前提」欄や Blocked by から外してください。`,
    ].join('\n'),
  });
};

module.exports = async ({ github, context, core, requestedIssue }) => {
  const requested = Number.parseInt(requestedIssue ?? '', 10);
  let chosen = null;

  // 選ぶのは1件だが、前提待ちの印を最新にするため候補はすべて確認する
  for (const { label, stage } of STAGES) {
    const issues = await github.paginate(github.rest.issues.listForRepo, {
      ...context.repo,
      state: 'open',
      labels: label,
      per_page: 100,
    });
    const candidates = issues
      .filter((issue) => issue.pull_request === undefined)
      .filter((issue) => Number.isNaN(requested) || issue.number === requested)
      .sort(
        (a, b) =>
          priorityRank(a) - priorityRank(b) ||
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      );

    for (const issue of candidates) {
      const trusted = await isTrustedLabel({
        github,
        context,
        core,
        issueNumber: issue.number,
        label,
      });
      if (!trusted) continue;

      const unresolved = await findUnresolvedPrerequisites({
        github,
        context,
        issue,
      });
      await syncWaitingLabel({ github, context, core, issue, unresolved });
      if (unresolved.length > 0 || chosen !== null) continue;

      chosen = { issue, stage };
    }
  }

  if (chosen === null) {
    core.info('対応できる issue はありません');
    core.setOutput('issue_number', '');
    core.setOutput('stage', '');
    return;
  }

  core.info(
    `#${chosen.issue.number}「${chosen.issue.title}」を ${chosen.stage} の対象に選びました`,
  );
  core.setOutput('issue_number', String(chosen.issue.number));
  core.setOutput('stage', chosen.stage);
};
