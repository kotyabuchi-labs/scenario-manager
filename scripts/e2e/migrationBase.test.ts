import { afterEach, describe, expect, it } from 'vitest';

import { createGithubEventGit } from './fixtures/githubEventGit';
import { resolveMigrationBase } from './migrationBase';

import type { GithubEventPolicy } from './githubEventSchema';

const repos: ReturnType<typeof createGithubEventGit>[] = [];
afterEach(() => {
  for (const repo of repos.splice(0)) repo.cleanup();
});

/** develop 側と衝突しないよう、別のファイルを変えるコミットを作る。 */
const commitOther = (
  { git, write }: ReturnType<typeof createGithubEventGit>,
  name: string,
) => {
  write('feature.txt', name);
  git('add', '--all');
  git('-c', 'core.hooksPath=', 'commit', '--quiet', '-m', name);
  return git('rev-parse', 'HEAD');
};

/** develop に別の PR が入ったあと、古い分岐点の PR をマージした履歴を作る。 */
const createQueueHistory = () => {
  const repo = createGithubEventGit();
  repos.push(repo);
  const { git, commit } = repo;
  const forkPoint = commit('fork point');
  const developTip = commit('other PR merged');
  git('checkout', '--quiet', '-b', 'feature', forkPoint);
  const prHead = commitOther(repo, 'PR change');
  git('checkout', '--quiet', '--detach', developTip);
  git(
    '-c',
    'core.hooksPath=',
    'merge',
    '--quiet',
    '--no-ff',
    '-m',
    'queue',
    prHead,
  );
  const merged = git('rev-parse', 'HEAD');
  return { ...repo, forkPoint, developTip, prHead, merged };
};

const policyOf = (
  event: 'merge_group' | 'pull_request' | 'workflow_dispatch',
  base: string,
  head: string,
) =>
  ({
    event,
    head,
    staticBase:
      event === 'workflow_dispatch'
        ? { kind: 'self', sha: head }
        : { kind: 'comparison', sha: base },
  }) as GithubEventPolicy;

describe('移行記録を引く比較元', { timeout: 30_000 }, () => {
  it('キューでPRをマージしたコミットはPRの分岐点で引く', () => {
    const { root, forkPoint, developTip, merged } = createQueueHistory();
    expect(
      resolveMigrationBase({
        root,
        base: developTip,
        head: merged,
        policy: policyOf('merge_group', developTip, merged),
      }),
    ).toBe(forkPoint);
  });

  it('developを取り込み済みのPRのマージは比較元そのものになる', () => {
    const repo = createGithubEventGit();
    repos.push(repo);
    const { git, commit } = repo;
    const developTip = commit('develop tip');
    git('checkout', '--quiet', '-b', 'feature', developTip);
    const prHead = commit('PR change');
    git('checkout', '--quiet', '--detach', developTip);
    git(
      '-c',
      'core.hooksPath=',
      'merge',
      '--quiet',
      '--no-ff',
      '-m',
      'merge',
      prHead,
    );
    const merged = git('rev-parse', 'HEAD');
    expect(
      resolveMigrationBase({
        root: repo.root,
        base: developTip,
        head: merged,
        policy: policyOf('merge_group', developTip, merged),
      }),
    ).toBe(developTip);
  });

  it('キューの組がマージコミットでなければ、比較元に戻さず止める', () => {
    const { root, forkPoint, prHead } = createQueueHistory();
    expect(() =>
      resolveMigrationBase({
        root,
        base: forkPoint,
        head: prHead,
        policy: policyOf('merge_group', forkPoint, prHead),
      }),
    ).toThrow('マージキューの組');
  });

  it('PR・全件・ローカルは比較元のまま引く', () => {
    const { root, developTip, merged } = createQueueHistory();
    for (const policy of [
      policyOf('pull_request', developTip, merged),
      policyOf('workflow_dispatch', developTip, merged),
      undefined,
    ])
      expect(
        resolveMigrationBase({ root, base: developTip, head: merged, policy }),
      ).toBe(developTip);
  });
});
