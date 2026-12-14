// Claude の実行結果を issue に反映する（actions/github-script から呼び出す）
//
// ラベルとコメントはここ（ワークフロー側）で決める。Claude の自己申告だけを信じず、
// 実装段階では PR が実際に作られたかを GitHub に問い合わせて確かめる。
const { LABELS, REPORT_MARKER } = require('./labels.cjs');

const parseOutput = (raw) => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
};

const removeLabel = async ({ github, context, issueNumber, label }) => {
  try {
    await github.rest.issues.removeLabel({
      ...context.repo,
      issue_number: issueNumber,
      name: label,
    });
  } catch (error) {
    if (error.status !== 404) throw error;
  }
};

const addLabel = ({ github, context, issueNumber, label }) =>
  github.rest.issues.addLabels({
    ...context.repo,
    issue_number: issueNumber,
    labels: [label],
  });

const comment = ({ github, context, issueNumber, body }) =>
  github.rest.issues.createComment({
    ...context.repo,
    issue_number: issueNumber,
    body,
  });

const failureBody = (runUrl, what) =>
  [
    REPORT_MARKER,
    `### ${what}を完了できませんでした`,
    '',
    `実行ログ: ${runUrl}`,
    '',
    'ログを確認し、必要ならこの issue に補足を書いてから、もう一度ラベルを付け直してください（調査は「起票」、実装は「承認済み」）。',
  ].join('\n');

const finishInvestigation = async ({
  github,
  context,
  issueNumber,
  output,
  runUrl,
}) => {
  await removeLabel({
    github,
    context,
    issueNumber,
    label: LABELS.INVESTIGATING,
  });

  const report = typeof output.report === 'string' ? output.report.trim() : '';
  if (output.status === 'ready' && report) {
    await comment({
      github,
      context,
      issueNumber,
      body: [
        REPORT_MARKER,
        '## 調査結果（Claude）',
        '',
        report,
        '',
        '---',
        'この方針で進めてよければ「承認済み」ラベルを付けてください。実装を始めます。',
        '方針を変えたい場合は、このコメントに続けて指示を書いてから「承認済み」を付けてください（指示も読んで実装します）。',
        '',
        `実行ログ: ${runUrl}`,
      ].join('\n'),
    });
    await addLabel({
      github,
      context,
      issueNumber,
      label: LABELS.INVESTIGATED,
    });
    return;
  }

  if (output.status === 'needs_info' && report) {
    await comment({
      github,
      context,
      issueNumber,
      body: [
        REPORT_MARKER,
        '## 確認したいこと（Claude）',
        '',
        report,
        '',
        '---',
        '回答をこの issue に書いてから、もう一度「起票」ラベルを付けてください。調査をやり直します。',
        '',
        `実行ログ: ${runUrl}`,
      ].join('\n'),
    });
    await addLabel({ github, context, issueNumber, label: LABELS.NEEDS_INFO });
    return;
  }

  await comment({
    github,
    context,
    issueNumber,
    body: failureBody(runUrl, '調査'),
  });
  await addLabel({ github, context, issueNumber, label: LABELS.NEEDS_INFO });
};

const finishImplementation = async ({
  github,
  context,
  issueNumber,
  branch,
  output,
  runUrl,
}) => {
  await removeLabel({ github, context, issueNumber, label: LABELS.WORKING });

  const { data: pulls } = await github.rest.pulls.list({
    ...context.repo,
    state: 'open',
    head: `${context.repo.owner}:${branch}`,
  });
  const pr = pulls[0];
  const summary =
    typeof output.summary === 'string' ? output.summary.trim() : '';

  if (pr !== undefined) {
    await comment({
      github,
      context,
      issueNumber,
      body: [
        REPORT_MARKER,
        `## 実装しました: #${pr.number}`,
        '',
        summary || '（要約なし）',
        '',
        '---',
        'PR をレビューしてください。修正してほしい点は PR に `@claude` を付けてコメントすると対応します。マージするとこの issue は「完了」になって閉じます。',
        '',
        `実行ログ: ${runUrl}`,
      ].join('\n'),
    });
    await addLabel({ github, context, issueNumber, label: LABELS.REVIEWING });
    return;
  }

  if (output.status === 'needs_info' && summary) {
    await comment({
      github,
      context,
      issueNumber,
      body: [
        REPORT_MARKER,
        '## 実装の前に確認したいこと（Claude）',
        '',
        summary,
        '',
        '---',
        '回答をこの issue に書いてから、もう一度「承認済み」ラベルを付けてください。',
        '',
        `実行ログ: ${runUrl}`,
      ].join('\n'),
    });
    await addLabel({ github, context, issueNumber, label: LABELS.NEEDS_INFO });
    return;
  }

  await comment({
    github,
    context,
    issueNumber,
    body: failureBody(runUrl, '実装'),
  });
  await addLabel({ github, context, issueNumber, label: LABELS.NEEDS_INFO });
};

module.exports = async ({
  github,
  context,
  stage,
  issueNumber,
  branch,
  rawOutput,
  runUrl,
}) => {
  const output = parseOutput(rawOutput);
  if (stage === 'investigate') {
    await finishInvestigation({ github, context, issueNumber, output, runUrl });
    return;
  }
  await finishImplementation({
    github,
    context,
    issueNumber,
    branch,
    output,
    runUrl,
  });
};
