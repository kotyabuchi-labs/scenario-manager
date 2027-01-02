import { describe, expect, it, vi } from 'vitest';

import { decideKick, kick } from '../../.github/scripts/full-test/kick.cjs';
import {
  decideReport,
  describeFailure,
  listMergedPulls,
  report,
} from '../../.github/scripts/full-test/report.cjs';

const now = Date.parse('2026-12-24T12:00:00Z');
const run = (value: Record<string, unknown> = {}) => ({
  id: 1,
  headSha: 'old',
  status: 'completed',
  conclusion: 'success',
  createdAt: '2026-12-24T06:00:00Z',
  url: 'https://example.com/runs/1',
  ...value,
});
const decide = (value: Record<string, unknown> = {}) =>
  decideKick({
    branch: 'develop',
    head: 'new',
    runs: [run()],
    now,
    ...value,
  }).isDue;

describe('全件テストを流す時期の判定', () => {
  it('変更があり、前回の開始からちょうど6時間たっていれば流す', () => {
    expect(decide()).toBe(true);
    expect(decide({ now: now - 1 })).toBe(false);
  });

  it('一度も流していなければ流す', () => {
    expect(decide({ runs: [] })).toBe(true);
  });

  it.each(['queued', 'in_progress'])('ほかの全件が%sなら流さない', (status) => {
    const active = run({ status, conclusion: null });
    expect(decide({ runs: [active, run()] })).toBe(false);
  });

  it.each([
    'success',
    'failure',
  ])('先端が前回と同じなら、結果が%sでも流し直さない', (conclusion) => {
    expect(decide({ head: 'old', runs: [run({ conclusion })] })).toBe(false);
  });

  it('途中で止めた全件は数えず、その前の全件と比べる', () => {
    const cancelled = run({
      headSha: 'new',
      conclusion: 'cancelled',
      createdAt: '2026-12-24T11:00:00Z',
    });
    expect(decide({ runs: [cancelled, run()] })).toBe(true);
    expect(decide({ runs: [cancelled, run({ headSha: 'new' })] })).toBe(false);
  });

  it('cronの動かないブランチは、前の全件が実行中でも直後でも流す', () => {
    const runs = [run({ status: 'in_progress', conclusion: null }), run()];
    expect(decide({ branch: 'vite-hono', runs, now: now - 1 })).toBe(true);
  });
});

describe('全件テストの起動', () => {
  const api = (id: number, headSha: string) => ({
    id,
    head_sha: headSha,
    status: 'completed',
    conclusion: 'success',
    created_at: '2020-01-01T00:00:00Z',
    html_url: 'https://example.com',
  });
  const setup = (
    lists: ReturnType<typeof api>[][],
    ref = 'refs/heads/develop',
  ) => {
    const listWorkflowRuns = vi.fn();
    for (const list of lists)
      listWorkflowRuns.mockResolvedValueOnce({ data: { workflow_runs: list } });
    listWorkflowRuns.mockResolvedValue({
      data: { workflow_runs: lists.at(-1) ?? [] },
    });
    const createWorkflowDispatch = vi.fn();
    const core = { notice: vi.fn(), setFailed: vi.fn() };
    const github = {
      rest: {
        repos: {
          getBranch: async () => ({ data: { commit: { sha: 'new' } } }),
        },
        actions: { listWorkflowRuns, createWorkflowDispatch },
      },
    };
    const start = () =>
      kick({
        github,
        context: { ref, repo: { owner: 'owner', repo: 'repo' } },
        core,
        wait: async () => {},
      });
    return { start, core, createWorkflowDispatch, listWorkflowRuns };
  };

  it('developのtest.ymlを1回起動し、一覧に出るまで待つ', async () => {
    const old = api(1, 'old');
    const { start, core, createWorkflowDispatch, listWorkflowRuns } = setup([
      [old],
      [old],
      [api(2, 'new'), old],
    ]);
    await start();
    expect(createWorkflowDispatch).toHaveBeenCalledExactlyOnceWith({
      owner: 'owner',
      repo: 'repo',
      workflow_id: 'test.yml',
      ref: 'develop',
    });
    expect(listWorkflowRuns).toHaveBeenCalledTimes(3);
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  it('動いているブランチの全件だけを見て、そのブランチで起動する', async () => {
    const { start, createWorkflowDispatch, listWorkflowRuns } = setup(
      [[], [api(1, 'new')]],
      'refs/heads/vite-hono',
    );
    await start();
    expect(listWorkflowRuns).toHaveBeenCalledWith(
      expect.objectContaining({ branch: 'vite-hono' }),
    );
    expect(createWorkflowDispatch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ ref: 'vite-hono' }),
    );
  });

  it('起動した全件が一覧に出なければ失敗にする', async () => {
    const { start, core } = setup([[api(1, 'old')]]);
    await start();
    expect(core.setFailed).toHaveBeenCalledOnce();
  });

  it('時期でなければ起動しない', async () => {
    const { start, createWorkflowDispatch } = setup([[api(1, 'new')]]);
    await start();
    expect(createWorkflowDispatch).not.toHaveBeenCalled();
  });
});

describe('全件テストの結果の知らせ方', () => {
  const failed = run({ id: 3, headSha: 'bad', conclusion: 'failure' });
  const success = run({ id: 2, headSha: 'good' });
  const openIssue = { number: 10 };

  it('落ちたらIssueを作り、開いていれば追記し、前に通ったコミットを添える', () => {
    const runs = [failed, success];
    expect(decideReport({ runId: 3, runs, openIssue: undefined })).toEqual({
      action: 'create',
      latest: failed,
      lastSuccess: success,
    });
    expect(decideReport({ runId: 3, runs, openIssue }).action).toBe('comment');
  });

  it('通ったら、開いているIssueだけを閉じる', () => {
    const runs = [run({ id: 4 }), failed];
    expect(decideReport({ runId: 4, runs, openIssue }).action).toBe('close');
    expect(decideReport({ runId: 4, runs, openIssue: undefined }).action).toBe(
      'none',
    );
  });

  it('古い全件を流し直して通っても、最新が落ちていれば閉じない', () => {
    expect(
      decideReport({ runId: 2, runs: [failed, success], openIssue }).action,
    ).toBe('none');
  });

  it('その間に入ったPRを、マージコミットからだけ拾う', async () => {
    const messages = [
      'Merge pull request #12 from owner/a\n\n題名',
      'fix: #99 を直す',
      "Merge branch 'main' into a",
      'Merge pull request #13 from owner/b',
    ];
    const paginate = async (
      _method: unknown,
      _params: unknown,
      map: (page: unknown) => unknown,
    ) =>
      map({
        data: { commits: messages.map((message) => ({ commit: { message } })) },
      });
    const pulls = await listMergedPulls({
      github: {
        paginate,
        rest: { repos: { compareCommitsWithBasehead: vi.fn() } },
      },
      context: { repo: { owner: 'owner', repo: 'repo' } },
      base: 'good',
      head: 'bad',
    });
    expect(pulls).toEqual([12, 13]);
    const body = describeFailure({
      branch: 'develop',
      latest: failed,
      lastSuccess: success,
      pulls,
      serverUrl: 'https://github.com',
      repo: { owner: 'owner', repo: 'repo' },
    });
    expect(body).toContain('https://github.com/owner/repo/compare/good...bad');
    expect(body).toContain('- #12\n- #13');
  });

  const send = async ({
    conclusion,
    issues,
    labelError,
    ref = 'refs/heads/develop',
  }: {
    conclusion: string;
    issues: { number: number }[];
    labelError?: Error & { status: number };
    ref?: string;
  }) => {
    const api = {
      createLabel: vi.fn(async () => {
        if (labelError !== undefined) throw labelError;
      }),
      listForRepo: vi.fn(async () => ({ data: issues })),
      create: vi.fn(),
      createComment: vi.fn(),
      update: vi.fn(),
    };
    const listWorkflowRuns = async () => ({
      data: {
        workflow_runs: [
          {
            id: 3,
            head_sha: 'bad',
            // 知らせる job が動いている間、その run はまだ終わっていない。
            status: 'in_progress',
            conclusion: null,
            created_at: '2026-12-24T06:00:00Z',
            html_url: 'https://example.com/runs/3',
          },
        ],
      },
    });
    await report({
      github: { rest: { issues: api, actions: { listWorkflowRuns } } },
      context: {
        ref,
        repo: { owner: 'owner', repo: 'repo' },
        serverUrl: 'https://github.com',
        runId: 3,
      },
      core: { notice: vi.fn() },
      conclusion,
    });
    return api;
  };
  const httpError = (status: number) =>
    Object.assign(new Error('失敗'), { status });

  it('ラベルが既にあっても、ラベルを付けたIssueを作る', async () => {
    const api = await send({
      conclusion: 'failure',
      issues: [],
      labelError: httpError(422),
    });
    expect(api.create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        labels: ['全件テスト失敗'],
        body: expect.stringContaining('https://example.com/runs/3'),
      }),
    );
  });

  it('vite-honoの失敗は、developと別のラベルのIssueにまとめる', async () => {
    const api = await send({
      conclusion: 'failure',
      issues: [],
      ref: 'refs/heads/vite-hono',
    });
    const labels = '全件テスト失敗（vite-hono）';
    expect(api.listForRepo).toHaveBeenCalledWith(
      expect.objectContaining({ labels }),
    );
    expect(api.create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        title: 'vite-hono の全件テストが落ちている',
        labels: [labels],
      }),
    );
  });

  it('ラベルを作れない理由がほかにあれば、失敗を隠さない', async () => {
    await expect(
      send({ conclusion: 'failure', issues: [], labelError: httpError(403) }),
    ).rejects.toThrow('失敗');
  });

  it('開いているIssueがあれば、作らずに追記する', async () => {
    const api = await send({ conclusion: 'failure', issues: [openIssue] });
    expect(api.create).not.toHaveBeenCalled();
    expect(api.createComment).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ issue_number: 10 }),
    );
    expect(api.update).not.toHaveBeenCalled();
  });

  it('通ったら、開いているIssueを閉じる', async () => {
    const api = await send({ conclusion: 'success', issues: [openIssue] });
    expect(api.update).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ issue_number: 10, state: 'closed' }),
    );
  });
});
