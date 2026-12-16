import { describe, expect, it } from 'vitest';

import {
  decideEnsureDeps,
  findGateRunsFor,
  gateEntriesFromJson,
  lockState,
  resolveTargetDir,
} from './ensureDeps.mjs';

describe('lockState', () => {
  it('lockfile と node_modules/.pnpm/lock.yaml が同じならそろっている', () => {
    expect(lockState('a: 1\n', 'a: 1\n')).toBe('in-sync');
  });

  it('改行コードだけの違いはそろっているとみなす', () => {
    expect(lockState('a: 1\r\nb: 2\r\n', 'a: 1\nb: 2\n')).toBe('in-sync');
  });

  it('node_modules/.pnpm/lock.yaml が無ければ missing', () => {
    expect(lockState('a: 1\n', null)).toBe('missing');
  });

  it('中身が違えば differs', () => {
    expect(lockState('next: 16.5.1\n', 'next: 16.1.6\n')).toBe('differs');
  });

  it('pnpm-lock.yaml が無いフォルダーは対象外', () => {
    expect(lockState(null, null)).toBe('no-lockfile');
  });
});

describe('resolveTargetDir', () => {
  it('引数があれば引数を使う', () => {
    expect(
      resolveTargetDir({
        args: ['C:/repo/wt'],
        stdinText: '{"cwd":"C:/other"}',
        fallback: 'C:/fallback',
      }),
    ).toBe('C:/repo/wt');
  });

  it('引数が無ければフックの stdin JSON の cwd を使う', () => {
    expect(
      resolveTargetDir({
        args: [],
        stdinText: '{"session_id":"x","cwd":"C:/repo/.claude/worktrees/a"}',
        fallback: 'C:/fallback',
      }),
    ).toBe('C:/repo/.claude/worktrees/a');
  });

  it('stdin が JSON でなければ実行中のフォルダーを使う', () => {
    expect(
      resolveTargetDir({ args: [], stdinText: '', fallback: 'C:/fallback' }),
    ).toBe('C:/fallback');
    expect(
      resolveTargetDir({
        args: [],
        stdinText: 'not json',
        fallback: 'C:/fallback',
      }),
    ).toBe('C:/fallback');
  });
});

describe('gateEntriesFromJson', () => {
  const ticket = (worktreeRoot: string, health: string) => ({
    worktree: 'wt',
    worktreeRoot,
    command: 'quality:changed',
    pid: 1,
    arrivedAt: '2026-12-16T00:00:00.000Z',
    health,
  });

  it('実行中と待機中の札をまとめて返す', () => {
    const json = {
      schemaVersion: 1,
      active: ticket('C:/repo/a', 'running'),
      waiting: [ticket('C:/repo/b', 'waiting')],
      unreadable: 0,
    };
    expect(
      gateEntriesFromJson(json)?.map((entry) => entry.worktreeRoot),
    ).toEqual(['C:/repo/a', 'C:/repo/b']);
  });

  it('実行中が無ければ待機中だけを返す', () => {
    const json = { schemaVersion: 1, active: null, waiting: [], unreadable: 0 };
    expect(gateEntriesFromJson(json)).toEqual([]);
  });

  it('読めない札があれば持ち主を確かめられないので null', () => {
    const json = { schemaVersion: 1, active: null, waiting: [], unreadable: 1 };
    expect(gateEntriesFromJson(json)).toBeNull();
  });

  it('形式が違えば null', () => {
    expect(gateEntriesFromJson({ schemaVersion: 2 })).toBeNull();
    expect(gateEntriesFromJson(null)).toBeNull();
  });
});

describe('findGateRunsFor', () => {
  const entry = (worktreeRoot: string, health: string) => ({
    worktreeRoot,
    command: 'quality:changed',
    pid: 1,
    health,
  });

  it('同じ worktree の実行中・止まった・待機中の札を拾う', () => {
    const entries = [
      entry('C:/repo/wt', 'running'),
      entry('C:/repo/wt', 'stalled'),
      entry('C:/repo/wt', 'waiting'),
    ];
    expect(findGateRunsFor(entries, 'C:/repo/wt', 'linux')).toHaveLength(3);
  });

  it('持ち主が終わった札と別の worktree の札は拾わない', () => {
    const entries = [
      entry('C:/repo/wt', 'owner-dead'),
      entry('C:/repo/other', 'running'),
    ];
    expect(findGateRunsFor(entries, 'C:/repo/wt', 'linux')).toEqual([]);
  });

  it('Windows ではパスの大文字小文字と区切り文字の違いを無視する', () => {
    const entries = [entry('C:\\Repo\\WT', 'running')];
    expect(findGateRunsFor(entries, 'c:/repo/wt', 'win32')).toHaveLength(1);
    expect(findGateRunsFor(entries, 'c:/repo/wt', 'linux')).toEqual([]);
  });
});

describe('decideEnsureDeps', () => {
  it('そろっていれば何もしない（キューも見ない）', () => {
    expect(decideEnsureDeps({ state: 'in-sync' })).toEqual({
      action: 'skip',
    });
  });

  it('pnpm-lock.yaml が無いフォルダーでは何もしない', () => {
    expect(decideEnsureDeps({ state: 'no-lockfile' })).toEqual({
      action: 'skip',
    });
  });

  it('node_modules が無ければキューを見ずに install する（ゲートは動けない）', () => {
    expect(decideEnsureDeps({ state: 'missing' })).toEqual({
      action: 'install',
    });
  });

  it('違っていて、その worktree のゲートが無ければ install する', () => {
    expect(decideEnsureDeps({ state: 'differs', gateRuns: [] })).toEqual({
      action: 'install',
    });
  });

  it('違っていても、その worktree でゲートが実行中・待機中なら install せず警告する', () => {
    const decision = decideEnsureDeps({
      state: 'differs',
      gateRuns: [
        {
          worktreeRoot: 'C:/repo/wt',
          command: 'quality:changed',
          pid: 42,
          health: 'running',
        },
      ],
    });
    expect(decision.action).toBe('warn');
    expect(decision.message).toContain('quality:changed');
    expect(decision.message).toContain('pnpm install --frozen-lockfile');
  });

  it('違っていて、キューを確かめられなければ install せず警告する', () => {
    const decision = decideEnsureDeps({ state: 'differs', gateRuns: null });
    expect(decision.action).toBe('warn');
    expect(decision.message).toContain('pnpm install --frozen-lockfile');
  });
});
