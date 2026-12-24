import { describe, expect, it } from 'vitest';

import { decideMergeQueueReuse } from './mergeQueueReuse';

const BASE = 'a'.repeat(40);
const PR_HEAD = 'b'.repeat(40);
const QUEUE_HEAD = 'c'.repeat(40);
const TREE = 'd'.repeat(40);
const FULL_PLAN = '1'.repeat(64);
const SELECTED_PLAN = '2'.repeat(64);

const manifest = (overrides: Record<string, unknown> = {}) => ({
  workflow: { runId: '123', attempt: 2 },
  eventPolicy: {
    schemaVersion: 1,
    repository: 'kotyabuchi-labs/scenario-manager',
    head: PR_HEAD,
    event: 'pull_request',
    eventRef: 'refs/pull/7/merge',
    staticBase: { kind: 'comparison', sha: BASE },
    impactBase: BASE,
    execution: 'changed-plus-smoke',
  },
  fullPlanDigest: FULL_PLAN,
  effectivePlanDigest: FULL_PLAN,
  ...overrides,
});

const input = (overrides: Record<string, unknown> = {}) => ({
  repository: 'kotyabuchi-labs/scenario-manager',
  baseSha: BASE,
  head: { sha: QUEUE_HEAD, parents: [BASE, PR_HEAD], tree: TREE },
  mergedTree: TREE,
  prRun: { runId: '123', attempt: 2 },
  manifest: manifest(),
  ...overrides,
});

describe('decideMergeQueueReuse', () => {
  it('中身が同じで、PRのCIが同じ比較元で全件を通っていれば再利用する', () => {
    expect(decideMergeQueueReuse(input())).toEqual({
      reuse: true,
      prHead: PR_HEAD,
      runId: '123',
      attempt: 2,
    });
  });

  it('組の親へのマージコミットでなければ再利用しない', () => {
    expect(
      decideMergeQueueReuse(
        input({ head: { sha: QUEUE_HEAD, parents: [PR_HEAD], tree: TREE } }),
      ),
    ).toMatchObject({ reuse: false, reason: 'NOT_MERGE_ONTO_BASE' });
  });

  it('PRのheadと中身が違えば再利用しない（前に別のPRがある、mainを取り込んでいない）', () => {
    expect(
      decideMergeQueueReuse(input({ mergedTree: 'e'.repeat(40) })),
    ).toMatchObject({ reuse: false, reason: 'TREE_DIFFERS' });
  });

  it('PRのheadに成功したCIが無ければ再利用しない', () => {
    expect(
      decideMergeQueueReuse(input({ prRun: null, manifest: null })),
    ).toMatchObject({ reuse: false, reason: 'NO_SUCCESSFUL_PR_RUN' });
  });

  it('計画を読めなければ再利用しない', () => {
    expect(
      decideMergeQueueReuse(input({ manifest: { broken: true } })),
    ).toMatchObject({ reuse: false, reason: 'MANIFEST_INVALID' });
  });

  it('計画が別のrunのものなら再利用しない', () => {
    expect(
      decideMergeQueueReuse(
        input({
          manifest: manifest({ workflow: { runId: '123', attempt: 1 } }),
        }),
      ),
    ).toMatchObject({ reuse: false, reason: 'MANIFEST_MISMATCH' });
  });

  it('計画が別のheadのものなら再利用しない', () => {
    expect(
      decideMergeQueueReuse(
        input({
          manifest: manifest({
            eventPolicy: { ...manifest().eventPolicy, head: BASE },
          }),
        }),
      ),
    ).toMatchObject({ reuse: false, reason: 'MANIFEST_MISMATCH' });
  });

  it('PRのCIの比較元が組の親と違えば再利用しない', () => {
    const other = 'f'.repeat(40);
    expect(
      decideMergeQueueReuse(
        input({
          manifest: manifest({
            eventPolicy: {
              ...manifest().eventPolicy,
              staticBase: { kind: 'comparison', sha: other },
              impactBase: other,
            },
          }),
        }),
      ),
    ).toMatchObject({ reuse: false, reason: 'STATIC_BASE_DIFFERS' });
  });

  it('PRのCIが差分で絞った実行なら再利用しない', () => {
    expect(
      decideMergeQueueReuse(
        input({ manifest: manifest({ effectivePlanDigest: SELECTED_PLAN }) }),
      ),
    ).toMatchObject({ reuse: false, reason: 'PR_RAN_SELECTION' });
  });
});
