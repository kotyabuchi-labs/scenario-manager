import { beforeEach, describe, expect, it, vi } from 'vitest';

import { assertGitCommit, gitRead } from './gitObjects';
import {
  resolveSurfaceMigrationOrigin,
  SURFACE_MIGRATION_V1_ORIGIN,
} from './surfaceMigrationOrigin';
import { readRevisionFile } from './trustedRevision';

vi.mock('./gitObjects', async (original) => ({
  ...(await original<typeof import('./gitObjects')>()),
  assertGitCommit: vi.fn(),
  gitRead: vi.fn(),
}));
vi.mock('./trustedRevision', async (original) => ({
  ...(await original<typeof import('./trustedRevision')>()),
  readRevisionFile: vi.fn(),
}));

const sha = 'a'.repeat(40);
const head = 'b'.repeat(40);
const digest = 'a'.repeat(64);
const root = '/fixture';
const revisions = { base: sha, head };
const artifacts = {
  inventory: 'e2e/ledger/inventory.generated.json',
  baseline: 'e2e/ledger/pending-baseline.json',
  legacy: 'e2e/ledger/legacy-tests.generated.json',
};
const originInput = { root, revisions, artifacts, coreBaselineDigest: digest };
const prRevisions = {
  ...revisions,
  eventPolicy: {
    schemaVersion: 1,
    event: 'pull_request',
    repository: 'example/repo',
    eventRef: 'refs/pull/42/merge',
    head,
    staticBase: { kind: 'comparison', sha },
    impactBase: 'c'.repeat(40),
    execution: 'direct-plus-smoke',
  },
} as const;
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(assertGitCommit).mockImplementation((_root, revision) => revision);
});

describe('初期移行の固定観測元', () => {
  it('比較元にv1の台帳だけがあれば、初期移行をやり直さず止める', () => {
    vi.mocked(readRevisionFile).mockReturnValue('{}');
    expect(() =>
      resolveSurfaceMigrationOrigin({ ...originInput, revisions: prRevisions }),
    ).toThrow('初期移行は終わっています');
    expect(gitRead).not.toHaveBeenCalled();
  });

  it('初回PRは正確な既存承認と固定祖先を要求する', () => {
    vi.mocked(readRevisionFile).mockReturnValue(undefined);
    const input = { ...originInput, revisions: prRevisions };
    expect(() => resolveSurfaceMigrationOrigin(input)).toThrow('外部承認');
    expect(() =>
      resolveSurfaceMigrationOrigin({
        ...input,
        bootstrapApproval: JSON.stringify({
          base: sha,
          head,
          digest: '0'.repeat(64),
        }),
      }),
    ).toThrow('一致');
    const approved = {
      ...input,
      bootstrapApproval: JSON.stringify({ base: sha, head, digest }),
    };
    expect(resolveSurfaceMigrationOrigin(approved)).toEqual({
      kind: 'approved-bootstrap-origin',
      staticBaseSha: sha,
      observationBaseSha: SURFACE_MIGRATION_V1_ORIGIN,
    });
    expect(gitRead).toHaveBeenCalledExactlyOnceWith(root, [
      'merge-base',
      '--is-ancestor',
      SURFACE_MIGRATION_V1_ORIGIN,
      head,
    ]);
    vi.mocked(gitRead).mockImplementationOnce(() => {
      throw new Error('祖先なし');
    });
    expect(() => resolveSurfaceMigrationOrigin(approved)).toThrow('祖先なし');
  });

  it('キューの組では、PRの初回承認があっても受け付けない', () => {
    vi.mocked(readRevisionFile).mockReturnValue(undefined);
    expect(() =>
      resolveSurfaceMigrationOrigin({
        ...originInput,
        revisions: {
          ...revisions,
          eventPolicy: {
            ...prRevisions.eventPolicy,
            event: 'merge_group',
            eventRef: `refs/heads/gh-readonly-queue/develop/pr-42-${head}`,
            impactBase: null,
            execution: 'static-only',
          },
        },
        bootstrapApproval: JSON.stringify({ base: sha, head, digest }),
      }),
    ).toThrow('v1成果物がありません');
  });

  it('静的成果物が一部だけある場合は固定祖先へ戻らない', () => {
    vi.mocked(readRevisionFile).mockImplementation((_root, _revision, path) =>
      path === artifacts.legacy ? '{}' : undefined,
    );
    expect(() =>
      resolveSurfaceMigrationOrigin({
        ...originInput,
        revisions: prRevisions,
        bootstrapApproval: JSON.stringify({ base: sha, head, digest }),
      }),
    ).toThrow('部分欠落');
    expect(gitRead).not.toHaveBeenCalled();
  });
});
