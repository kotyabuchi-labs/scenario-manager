import { afterEach, describe, expect, it, vi } from 'vitest';

import { createGithubEventGit } from './fixtures/githubEventGit';
import events from './fixtures/githubEvents.json';
import { parseGithubEvent, resolveGithubEventPolicy } from './githubEvent';
import { githubEventPolicySchema } from './githubEventSchema';

import { join } from 'node:path';

const roots: ReturnType<typeof createGithubEventGit>[] = [];
const createRepo = () => {
  const repo = createGithubEventGit();
  roots.push(repo);
  return repo;
};
afterEach(() => {
  vi.unstubAllEnvs();
  for (const repo of roots.splice(0)) repo.cleanup();
});

const pullRequest = (
  base: string,
  head: string,
  baseRef = events.pull_request.payload.pull_request.base.ref,
) =>
  parseGithubEvent({
    name: 'pull_request',
    ...events.pull_request,
    payload: {
      ...events.pull_request.payload,
      pull_request: {
        base: {
          ...events.pull_request.payload.pull_request.base,
          sha: base,
          ref: baseRef,
        },
        head: { sha: head },
      },
    },
  });

const mergeGroup = (base: string, head: string) => {
  const ref = `refs/heads/gh-readonly-queue/develop/pr-42-${'b'.repeat(40)}`;
  return parseGithubEvent({
    name: 'merge_group',
    context: { ...events.merge_group.context, sha: head, ref },
    payload: {
      ...events.merge_group.payload,
      merge_group: {
        ...events.merge_group.payload.merge_group,
        head_sha: head,
        head_ref: ref,
        base_sha: base,
      },
    },
  });
};

describe('GitHubイベントのJSON契約', () => {
  it.each(Object.entries(events))('%sから固定headを選ぶ', (name, fixture) => {
    const parsed = parseGithubEvent({ name, ...fixture });
    expect(parsed.event).toBe(name);
    expect(parsed.head).toBe(
      name === 'pull_request' ? 'b'.repeat(40) : fixture.context.sha,
    );
    expect(parsed).toMatchObject({
      repository: fixture.context.repository,
      eventRef: fixture.context.ref,
    });
  });

  it('移行の大元のブランチ（vite-hono）向けのPRも、イベントのbaseを比較元にする', () => {
    const { base, head } = events.pull_request.payload.pull_request;
    expect(pullRequest(base.sha, head.sha, 'vite-hono')).toMatchObject({
      event: 'pull_request',
      base: base.sha,
      head: head.sha,
    });
  });

  it.each(['main', 'feature/other'])('%s向けのPRを拒否する', (baseRef) => {
    const { base, head } = events.pull_request.payload.pull_request;
    expect(() => pullRequest(base.sha, head.sha, baseRef)).toThrow();
  });

  it.each([
    { name: 'pull_request_target', ...events.pull_request },
    {
      name: 'pull_request',
      ...events.pull_request,
      context: { ...events.pull_request.context, ref: 'refs/pull/41/merge' },
    },
    {
      name: 'pull_request',
      ...events.pull_request,
      context: {
        ...events.pull_request.context,
        repository: 'another/repository',
      },
    },
    {
      name: 'merge_group',
      ...events.merge_group,
      context: { ...events.merge_group.context, sha: 'd'.repeat(40) },
    },
    {
      name: 'merge_group',
      ...events.merge_group,
      context: {
        ...events.merge_group.context,
        ref: 'refs/heads/gh-readonly-queue/develop/pr-41-'.concat(
          'b'.repeat(40),
        ),
      },
    },
    {
      name: 'merge_group',
      ...events.merge_group,
      context: {
        ...events.merge_group.context,
        repository: 'another/repository',
      },
    },
    {
      name: 'merge_group',
      ...events.merge_group,
      payload: {
        ...events.merge_group.payload,
        merge_group: {
          ...events.merge_group.payload.merge_group,
          base_ref: 'refs/heads/main',
        },
      },
    },
    {
      name: 'merge_group',
      ...events.merge_group,
      payload: {
        ...events.merge_group.payload,
        merge_group: {
          ...events.merge_group.payload.merge_group,
          base_sha: '0'.repeat(40),
        },
      },
    },
    {
      name: 'merge_group',
      context: {
        ...events.merge_group.context,
        ref: 'refs/heads/feature/pr-42',
      },
      payload: {
        ...events.merge_group.payload,
        merge_group: {
          ...events.merge_group.payload.merge_group,
          head_ref: 'refs/heads/feature/pr-42',
        },
      },
    },
    { ...events.workflow_dispatch, name: 'push' },
    { ...events.workflow_dispatch, name: 'schedule' },
    {
      name: 'workflow_dispatch',
      ...events.workflow_dispatch,
      payload: { ref: 'unrelated' },
    },
  ])('不正なイベント情報を拒否する ($name)', (input) => {
    expect(() => parseGithubEvent(input)).toThrow();
  });
});

describe('GitHubイベントを実Gitへ固定する', { timeout: 30_000 }, () => {
  it('PRはdevelopを取り込んでいなくても分岐点を比較元にし、graft・replace・環境汚染を無効化する', () => {
    const { root, git, write, commit } = createRepo();
    const mergeBase = commit('ancestor');
    const eventBase = commit('base branch');
    git('checkout', '--detach', mergeBase);
    const head = commit('PR branch');
    const tree = git('rev-parse', 'HEAD^{tree}');
    const forged = git(
      'commit-tree',
      tree,
      '-p',
      eventBase,
      '-m',
      'fake ancestry',
    );
    git('replace', head, forged);
    write('.git/info/grafts', `${head} ${eventBase}\n`);
    vi.stubEnv('GIT_DIR', join(root, 'wrong-repository'));
    vi.stubEnv('GIT_INDEX_FILE', join(root, 'wrong-index'));
    vi.stubEnv('GIT_GRAFT_FILE', join(root, '.git/info/grafts'));
    const policy = resolveGithubEventPolicy({
      root,
      event: pullRequest(eventBase, head),
    });
    expect(policy).toMatchObject({
      event: 'pull_request',
      head,
      staticBase: { kind: 'comparison', sha: mergeBase },
      impactBase: mergeBase,
      execution: 'direct-plus-smoke',
    });
    expect(githubEventPolicySchema.parse(policy)).toEqual(policy);
  });

  it('PRの複数merge-baseとshallow履歴を拒否する', () => {
    const { root, git, write, commit } = createRepo();
    const ancestor = commit('ancestor');
    const left = commit('left');
    git('checkout', '--detach', ancestor);
    const right = commit('right');
    const tree = git('rev-parse', 'HEAD^{tree}');
    const base = git(
      'commit-tree',
      tree,
      '-p',
      left,
      '-p',
      right,
      '-m',
      'left merge',
    );
    const head = git(
      'commit-tree',
      tree,
      '-p',
      right,
      '-p',
      left,
      '-m',
      'right merge',
    );
    git('checkout', '--detach', head);
    const event = pullRequest(base, head);
    expect(() => resolveGithubEventPolicy({ root, event })).toThrow('一意');
    write('.git/shallow', `${head}\n`);
    expect(() => resolveGithubEventPolicy({ root, event })).toThrow('shallow');
  });

  it('マージキューは組の親を比較元にして静的検査だけの方針にし、親が祖先でなければ拒否する', () => {
    const { root, git, commit } = createRepo();
    const initial = commit('initial');
    const base = commit('develop tip');
    const head = commit('queue group');
    expect(
      resolveGithubEventPolicy({ root, event: mergeGroup(base, head) }),
    ).toMatchObject({
      event: 'merge_group',
      head,
      staticBase: { kind: 'comparison', sha: base },
      impactBase: null,
      execution: 'static-only',
    });
    git('checkout', '--quiet', '--detach', initial);
    const unrelated = commit('not in queue');
    git('checkout', '--quiet', '--detach', head);
    expect(() =>
      resolveGithubEventPolicy({ root, event: mergeGroup(unrelated, head) }),
    ).toThrow();
    expect(() =>
      resolveGithubEventPolicy({
        root,
        event: mergeGroup('f'.repeat(40), head),
      }),
    ).toThrow();
  });

  it('workflow_dispatchはイベントSHAの現在整合だけを対象にし、全件を流す', () => {
    const { root, commit } = createRepo();
    const head = commit('dispatched');
    const fixture = events.workflow_dispatch;
    const event = parseGithubEvent({
      name: 'workflow_dispatch',
      ...fixture,
      context: { ...fixture.context, sha: head },
    });
    expect(resolveGithubEventPolicy({ root, event })).toMatchObject({
      event: 'workflow_dispatch',
      head,
      impactBase: null,
      execution: 'full-required',
      staticBase: { kind: 'self', sha: head },
    });
    commit('ref moved');
    expect(() => resolveGithubEventPolicy({ root, event })).toThrow('HEAD');
  });
});
