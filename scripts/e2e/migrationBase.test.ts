import { afterEach, describe, expect, it } from 'vitest';

import { createGithubEventGit } from './fixtures/githubEventGit';
import { resolveMigrationBase } from './migrationBase';

import type { GithubEventPolicy } from './githubEventSchema';

const repos: ReturnType<typeof createGithubEventGit>[] = [];
afterEach(() => {
  for (const repo of repos.splice(0)) repo.cleanup();
});

/** main 側と衝突しないよう、別のファイルを変えるコミットを作る。 */
const commitOther = (
  { git, write }: ReturnType<typeof createGithubEventGit>,
  name: string,
) => {
  write('feature.txt', name);
  git('add', '--all');
  git('-c', 'core.hooksPath=', 'commit', '--quiet', '-m', name);
  return git('rev-parse', 'HEAD');
};

/** main に別の PR が入ったあと、古い分岐点の PR をマージした履歴を作る。 */
const createQueueHistory = () => {
  const repo = createGithubEventGit();
  repos.push(repo);
  const { git, commit } = repo;
  const forkPoint = commit('fork point');
  const mainTip = commit('other PR merged');
  git('checkout', '--quiet', '-b', 'feature', forkPoint);
  const prHead = commitOther(repo, 'PR change');
  git('checkout', '--quiet', '--detach', mainTip);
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
  return { ...repo, forkPoint, mainTip, prHead, merged };
};

const policyOf = (
  event: 'push' | 'merge_group' | 'pull_request' | 'schedule',
  base: string,
  head: string,
) =>
  ({
    event,
    head,
    staticBase:
      event === 'schedule'
        ? { kind: 'self', sha: head }
        : { kind: 'comparison', sha: base },
  }) as GithubEventPolicy;

describe('移行記録を引く比較元', { timeout: 30_000 }, () => {
  it.each([
    'merge_group',
    'push',
  ] as const)('%sでPRをマージしたコミットはPRの分岐点で引く', (event) => {
    const { root, forkPoint, mainTip, merged } = createQueueHistory();
    expect(
      resolveMigrationBase({
        root,
        base: mainTip,
        head: merged,
        policy: policyOf(event, mainTip, merged),
      }),
    ).toBe(forkPoint);
  });

  it('mainを取り込み済みのPRのマージは比較元そのものになる', () => {
    const repo = createGithubEventGit();
    repos.push(repo);
    const { git, commit } = repo;
    const mainTip = commit('main tip');
    git('checkout', '--quiet', '-b', 'feature', mainTip);
    const prHead = commit('PR change');
    git('checkout', '--quiet', '--detach', mainTip);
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
        base: mainTip,
        head: merged,
        policy: policyOf('push', mainTip, merged),
      }),
    ).toBe(mainTip);
  });

  it('pushで第1親が比較元でないコミットは比較元のまま引く', () => {
    const { root, forkPoint, merged, prHead } = createQueueHistory();
    expect(
      resolveMigrationBase({
        root,
        base: forkPoint,
        head: merged,
        policy: policyOf('push', forkPoint, merged),
      }),
    ).toBe(forkPoint);
    expect(
      resolveMigrationBase({
        root,
        base: forkPoint,
        head: prHead,
        policy: policyOf('push', forkPoint, prHead),
      }),
    ).toBe(forkPoint);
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

  it('PR・定期実行・ローカルは比較元のまま引く', () => {
    const { root, mainTip, merged } = createQueueHistory();
    for (const policy of [
      policyOf('pull_request', mainTip, merged),
      policyOf('schedule', mainTip, merged),
      undefined,
    ])
      expect(
        resolveMigrationBase({ root, base: mainTip, head: merged, policy }),
      ).toBe(mainTip);
  });
});
