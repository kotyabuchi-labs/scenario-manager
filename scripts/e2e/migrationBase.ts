import { assertGitCommit, gitRead } from './gitObjects';

import type { GithubEventPolicy } from './githubEventSchema';

const parentsOf = (root: string, head: string) =>
  gitRead(root, ['rev-list', '--parents', '--max-count=1', head])
    .toString('utf8')
    .trim()
    .split(/\s+/)
    .slice(1);

/**
 * 移行記録（migrations.json）を引く比較元を決める。
 *
 * 移行記録は PR の分岐点の SHA で書く。マージキュー（merge_group）は、
 * PR を比較元（組の親）にマージしたコミットを検査するので、
 * そのときは比較元と PR の head の merge-base（PR の分岐点）で引く。
 * PR が最新の develop を取り込み済みなら、分岐点は比較元そのものになる。
 */
export const resolveMigrationBase = ({
  root,
  base,
  head,
  policy,
}: {
  root: string;
  base: string;
  head: string;
  policy?: GithubEventPolicy | undefined;
}) => {
  if (policy?.event !== 'merge_group') return base;
  const parents = parentsOf(root, head);
  const [first, merged] = parents;
  const isMergeOntoBase =
    parents.length === 2 && first === base && merged !== undefined;
  // キューは「マージコミット・1組に PR 1件」で運用する（計画 merge-queue（655031a3））。
  // それ以外の組では分岐点を決められないので、黙って比較元に戻さず止める。
  if (!isMergeOntoBase)
    throw new Error(
      'マージキューの組が「組の親へのマージコミット」ではありません。キューの設定（マージ方法・1組の件数）を確かめてください',
    );
  const forkPoints = gitRead(root, ['merge-base', '--all', base, merged])
    .toString('utf8')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const [forkPoint] = forkPoints;
  if (forkPoints.length !== 1 || forkPoint === undefined)
    throw new Error('マージしたPRの分岐点を一意に確定できません');
  return assertGitCommit(root, forkPoint);
};
