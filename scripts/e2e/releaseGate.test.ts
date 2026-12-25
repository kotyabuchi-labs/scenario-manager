import { describe, expect, it, vi } from 'vitest';

import {
  checkRelease,
  findProblems,
} from '../../.github/scripts/release/gate.cjs';

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const valid = {
  headRef: 'release/2026-12-25',
  isFork: false,
  fullTests: [{ conclusion: 'success' }],
  headTree: 'tree',
  mergeTree: 'tree',
};

describe('mainに出す条件', () => {
  it.each([
    'release/2026-12-25',
    'hotfix/login',
  ])('%sは、全件が通り、mainとマージしても中身が同じなら出せる', (headRef) => {
    expect(findProblems({ ...valid, headRef })).toEqual([]);
  });

  it.each([
    [
      'ふつうのブランチ（ほかの条件は案内しない）',
      { headRef: 'claude/release/x', fullTests: [], mergeTree: 'other' },
      /release\/ か/u,
    ],
    ['フォーク', { isFork: true }, /release\/ か/u],
    ['全件が流れていない', { fullTests: [] }, /全件テストがありません/u],
    [
      '全件が落ちた・止まった・実行中',
      {
        fullTests: [
          { conclusion: 'failure' },
          { conclusion: 'cancelled' },
          { conclusion: null },
        ],
      },
      /全件テストがありません/u,
    ],
    ['hotfixの戻し忘れ', { mergeTree: 'other' }, /release ブランチを切り直/u],
    [
      'hotfixを切ったあとにmainが進んだ',
      { headRef: 'hotfix/login', mergeTree: 'other' },
      /main を取り込み/u,
    ],
  ])('%sなら出せない', (_name, value, message) => {
    const problems = findProblems({ ...valid, ...value });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(message);
  });

  // 実際の git で、イベントのあとに進んだ main と比べることを確かめる
  it('流し直したときも今のmainと比べ、PRのheadで流した全件だけを証拠にする', async () => {
    const root = await mkdtemp(join(tmpdir(), 'release-gate-'));
    try {
      const work = join(root, 'work');
      const git = (...args: string[]) =>
        execFileSync(
          'git',
          [
            '-c',
            'user.name=test',
            '-c',
            'user.email=test@example.com',
            ...args,
          ],
          { cwd: work, encoding: 'utf8', stdio: 'pipe' },
        ).trim();
      const commit = async (file: string, content: string) => {
        await writeFile(join(work, file), content);
        git('add', file);
        git('commit', '-m', file);
        return git('rev-parse', 'HEAD');
      };
      execFileSync('git', ['init', '-q', '--bare', join(root, 'origin')]);
      execFileSync('git', ['init', '-q', '-b', 'main', work]);
      git('remote', 'add', 'origin', join(root, 'origin'));
      await commit('a.txt', 'base');
      git('push', '-q', 'origin', 'main');
      git('switch', '-q', '-c', valid.headRef);
      const head = await commit('a.txt', 'release');

      const listWorkflowRuns = vi.fn(async () => ({
        data: { workflow_runs: [{ conclusion: 'success' }] },
      }));
      const check = async () => {
        const core = { error: vi.fn(), setFailed: vi.fn() };
        await checkRelease({
          github: { rest: { actions: { listWorkflowRuns } } },
          context: {
            repo: { owner: 'owner', repo: 'repo' },
            payload: {
              pull_request: {
                head: {
                  ref: valid.headRef,
                  sha: head,
                  repo: { full_name: 'owner/repo' },
                },
                base: { ref: 'main', repo: { full_name: 'owner/repo' } },
              },
            },
          },
          core,
          exec: {
            getExecOutput: async (
              command: string,
              args: string[],
              options: { ignoreReturnCode?: boolean },
            ) => {
              const { status, stdout } = spawnSync(command, args, {
                cwd: work,
                encoding: 'utf8',
              });
              if (status !== 0 && options.ignoreReturnCode !== true)
                throw new Error(`git ${args[0]} が失敗しました`);
              return { stdout };
            },
          },
        });
        return core.setFailed.mock.calls.length === 0;
      };

      expect(await check()).toBe(true);
      expect(listWorkflowRuns).toHaveBeenCalledWith(
        expect.objectContaining({
          workflow_id: 'test.yml',
          event: 'workflow_dispatch',
          head_sha: head,
        }),
      );

      git('switch', '-q', 'main');
      await commit('b.txt', 'hotfix');
      git('push', '-q', 'origin', 'main');
      expect(await check()).toBe(false);

      // 同じ行を変えてコンフリクトする
      git('reset', '-q', '--hard', 'HEAD~1');
      await commit('a.txt', 'hotfix');
      git('push', '-q', '--force', 'origin', 'main');
      expect(await check()).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
