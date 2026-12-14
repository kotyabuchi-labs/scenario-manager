// Claude に渡す issue の内容をファイルに書き出す（actions/github-script から呼び出す）
//
// 公開リポジトリなので、書き込み権限のない人のコメントは渡さない（プロンプトインジェクション対策）。
// パイプライン自身（github-actions[bot] / claude[bot]）のコメントは、前段の調査結果として渡す。
const fs = require('node:fs');
const path = require('node:path');

const TRUSTED_ASSOCIATIONS = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);
const TRUSTED_BOTS = new Set(['github-actions[bot]', 'claude[bot]']);

const isTrusted = (item) =>
  TRUSTED_ASSOCIATIONS.has(item.author_association) ||
  TRUSTED_BOTS.has(item.user?.login ?? '');

module.exports = async ({ github, context, issueNumber, outputPath }) => {
  const { data: issue } = await github.rest.issues.get({
    ...context.repo,
    issue_number: issueNumber,
  });
  const comments = await github.paginate(github.rest.issues.listComments, {
    ...context.repo,
    issue_number: issueNumber,
    per_page: 100,
  });

  const trusted = comments.filter(isTrusted);
  const skipped = comments.length - trusted.length;
  const labels = issue.labels
    .map((l) => (typeof l === 'string' ? l : l.name))
    .join(', ');

  const lines = [
    `# Issue #${issue.number}: ${issue.title}`,
    '',
    `- 作成者: ${issue.user?.login ?? '不明'}（${issue.author_association}）`,
    `- 作成日時: ${issue.created_at}`,
    `- ラベル: ${labels || 'なし'}`,
    `- URL: ${issue.html_url}`,
    '',
    '## 本文',
    '',
    issue.body?.trim() || '（本文なし）',
    '',
    '## コメント（古い順）',
    '',
  ];

  if (trusted.length === 0) {
    lines.push('（コメントなし）', '');
  }
  for (const comment of trusted) {
    lines.push(
      `### ${comment.user?.login ?? '不明'} / ${comment.created_at}`,
      '',
      comment.body?.trim() ?? '',
      '',
    );
  }
  if (skipped > 0) {
    lines.push(
      `（書き込み権限のないユーザーのコメント ${skipped} 件は省略しました）`,
      '',
    );
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, lines.join('\n'));
};
