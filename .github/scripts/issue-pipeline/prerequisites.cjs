// issue の前提（先に片付いている必要がある issue / PR）を調べる
//
// 前提は2か所から読む:
// 1. 本文の「前提」見出しの下に書かれた #番号（issue フォームの「前提」欄がこの形になる）
// 2. GitHub 標準の依存関係「Blocked by」
//
// 解決の条件:
// - PR: マージ済み
// - issue: 完了としてクローズ済み（「対応しない」でのクローズは解決とみなさない）

// 「## 前提」「### 前提」などの見出しから、次の見出しまでを前提欄とみなす
const SECTION_PATTERN = /^#{1,6}\s*前提\s*$/m;
const NEXT_HEADING_PATTERN = /^#{1,6}\s/m;
// フォームの空欄は "_No response_" になる
const EMPTY_FIELD = '_No response_';

const extractSection = (body) => {
  const match = SECTION_PATTERN.exec(body ?? '');
  if (match === null) return '';
  const rest = (body ?? '').slice(match.index + match[0].length);
  const next = NEXT_HEADING_PATTERN.exec(rest);
  const section = next === null ? rest : rest.slice(0, next.index);
  return section.replace(EMPTY_FIELD, '');
};

// 前提欄から、このリポジトリの issue / PR 番号を取り出す（#36 と URL の両方に対応）
const parseReferences = ({ body, owner, repo }) => {
  const section = extractSection(body);
  const numbers = new Set();
  for (const m of section.matchAll(/(?:^|[^\w/])#(\d+)\b/g)) {
    numbers.add(Number(m[1]));
  }
  const urlPattern = new RegExp(
    `github\\.com/${owner}/${repo}/(?:issues|pull)/(\\d+)`,
    'gi',
  );
  for (const m of section.matchAll(urlPattern)) {
    numbers.add(Number(m[1]));
  }
  return [...numbers];
};

const describeIssueState = (issue) => {
  if (issue.state !== 'closed') return 'まだオープン';
  if (issue.state_reason === 'not_planned')
    return '「対応しない」でクローズされた';
  return null;
};

// 番号1つを調べ、未解決なら理由を返す（解決済みなら null）
const checkReference = async ({ github, context, number }) => {
  let issue;
  try {
    ({ data: issue } = await github.rest.issues.get({
      ...context.repo,
      issue_number: number,
    }));
  } catch (error) {
    if (error.status === 404 || error.status === 410) return '見つからない';
    throw error;
  }

  if (issue.pull_request !== undefined) {
    const { data: pr } = await github.rest.pulls.get({
      ...context.repo,
      pull_number: number,
    });
    if (pr.merged) return null;
    return pr.state === 'closed'
      ? 'マージされずにクローズされた'
      : 'まだマージされていない';
  }
  return describeIssueState(issue);
};

const listBlockedBy = async ({ github, context, issueNumber }) => {
  try {
    const { data } = await github.request(
      'GET /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocked_by',
      { ...context.repo, issue_number: issueNumber, per_page: 100 },
    );
    return data;
  } catch (error) {
    // 依存関係の機能が使えない場合は「Blocked by なし」として扱う
    if (error.status === 404) return [];
    throw error;
  }
};

/**
 * 未解決の前提を返す。空配列なら前提はすべて片付いている。
 * @returns {Promise<{ ref: string, url: string, reason: string }[]>}
 */
const findUnresolvedPrerequisites = async ({ github, context, issue }) => {
  const unresolved = [];
  const { owner, repo } = context.repo;

  const numbers = parseReferences({ body: issue.body, owner, repo }).filter(
    (n) => n !== issue.number,
  );
  for (const number of numbers) {
    const reason = await checkReference({ github, context, number });
    if (reason !== null) {
      unresolved.push({
        ref: `#${number}`,
        url: `https://github.com/${owner}/${repo}/issues/${number}`,
        reason,
      });
    }
  }

  const blockers = await listBlockedBy({
    github,
    context,
    issueNumber: issue.number,
  });
  for (const blocker of blockers) {
    const sameRepo = blocker.repository_url?.endsWith(
      `/repos/${owner}/${repo}`,
    );
    const ref = sameRepo ? `#${blocker.number}` : blocker.html_url;
    // 本文にも書かれていて調べ済みのものは重ねない
    if (sameRepo && numbers.includes(blocker.number)) continue;
    const reason = describeIssueState(blocker);
    if (reason !== null) {
      unresolved.push({
        ref,
        url: blocker.html_url,
        reason: `Blocked by: ${reason}`,
      });
    }
  }

  return unresolved;
};

module.exports = { findUnresolvedPrerequisites, parseReferences };
