import { isNil } from 'ramda';
import { z } from 'zod';

import {
  githubDispatchRefSchema,
  githubEventContextSchema,
  githubEventPolicySchema,
  githubMergeGroupSchema,
  githubPullRequestSchema,
} from './githubEventSchema';
import {
  assertGitCommit,
  gitOid,
  gitRead,
  resolveGitCommit,
} from './gitObjects';
import { assertWorkingRoot } from './gitWorkingFiles';

import { resolve } from 'node:path';

const isZero = (sha: string) => /^0+$/.test(sha);
const dispatchPayload = z.object({ ref: z.string().optional() });

/** GitHubイベントの必須値を読み、refとrepoの取り違えを先に拒否する。 */
export const parseGithubEvent = (input: {
  name: unknown;
  payload: unknown;
  context: { sha: unknown; ref: unknown; repository: unknown };
}) => {
  const {
    sha,
    ref: eventRef,
    repository,
  } = githubEventContextSchema.parse(input.context);
  if (isZero(sha)) throw new Error('GitHubイベントのSHAが空です');
  const common = { repository, eventRef };
  if (input.name === 'pull_request') {
    const {
      number,
      pull_request: { base, head },
    } = githubPullRequestSchema.parse(input.payload);
    if (
      base.repo.full_name !== repository ||
      eventRef !== `refs/pull/${number}/merge`
    )
      throw new Error(
        'pull_requestイベントのrefまたはrepositoryが一致しません',
      );
    if (
      isZero(base.sha) ||
      isZero(head.sha) ||
      base.sha.length !== sha.length ||
      head.sha.length !== sha.length
    )
      throw new Error('pull_requestのbase/head SHAが不正です');
    return {
      ...common,
      event: 'pull_request' as const,
      head: head.sha,
      base: base.sha,
    };
  }
  if (input.name === 'merge_group') {
    const { merge_group: group, repository: groupRepository } =
      githubMergeGroupSchema.parse(input.payload);
    if (
      group.head_ref !== eventRef ||
      group.head_sha !== sha ||
      groupRepository.full_name !== repository ||
      isZero(group.base_sha) ||
      group.base_sha.length !== sha.length
    )
      throw new Error(
        'merge_groupイベントのref、repositoryまたはSHAが一致しません',
      );
    return {
      ...common,
      event: 'merge_group' as const,
      head: group.head_sha,
      base: group.base_sha,
    };
  }
  if (input.name === 'workflow_dispatch') {
    const { ref } = dispatchPayload.parse(input.payload);
    if (
      !githubDispatchRefSchema.safeParse(eventRef).success ||
      (!isNil(ref) &&
        ref !== eventRef &&
        ref !== eventRef.replace(/^refs\/(heads|tags)\//, ''))
    )
      throw new Error('workflow_dispatchのrefが一致しません');
    return { ...common, event: 'workflow_dispatch' as const, head: sha };
  }
  throw new Error('対応するGitHub Actionsイベントが必要です');
};

type GithubEvent = ReturnType<typeof parseGithubEvent>;

/** checkoutと比較元をGit objectに固定し、イベントごとの実行方針を返す。 */
export const resolveGithubEventPolicy = ({
  root,
  event,
}: {
  root: string;
  event: GithubEvent;
}) => {
  const format = assertWorkingRoot(resolve(root));
  if (
    gitRead(root, ['rev-parse', '--is-shallow-repository'])
      .toString('utf8')
      .trim() !== 'false'
  )
    throw new Error('GitHubイベントの比較にはshallowでないGit履歴が必要です');
  const head = assertGitCommit(root, gitOid(format, event.head));
  if (resolveGitCommit(root, 'HEAD') !== head)
    throw new Error('checkout HEADがGitHubイベントのhead SHAと一致しません');
  const common = {
    schemaVersion: 1,
    event: event.event,
    repository: event.repository,
    eventRef: event.eventRef,
    head,
  };
  if (event.event === 'pull_request') {
    const base = assertGitCommit(root, gitOid(format, event.base));
    const merge = gitRead(root, ['merge-base', '--all', base, head])
      .toString('utf8')
      .trim();
    if (merge.split(/\s+/).length !== 1 || !merge)
      throw new Error('PRのmerge-baseを一意に確定できません');
    // develop を取り込んでいない PR でも、develop 側の変更を PR の差分に混ぜないよう、
    // 静的比較も PR の分岐点を比較元にする。
    const forkPoint = assertGitCommit(root, gitOid(format, merge));
    return githubEventPolicySchema.parse({
      ...common,
      staticBase: { kind: 'comparison', sha: forkPoint },
      impactBase: forkPoint,
      execution: 'direct-plus-smoke',
    });
  }
  if (event.event === 'merge_group') {
    // キューの組の親（develop の先端）。組の中で増えた分だけを比較する。
    const base = assertGitCommit(root, gitOid(format, event.base));
    gitRead(root, ['merge-base', '--is-ancestor', base, head]);
    return githubEventPolicySchema.parse({
      ...common,
      staticBase: { kind: 'comparison', sha: base },
      impactBase: null,
      execution: 'static-only',
    });
  }
  return githubEventPolicySchema.parse({
    ...common,
    staticBase: { kind: 'self', sha: head },
    impactBase: null,
    execution: 'full-required',
  });
};
