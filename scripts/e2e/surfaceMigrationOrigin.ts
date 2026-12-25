import { isNil } from 'ramda';

import { assertGitCommit, gitRead } from './gitObjects';
import { SURFACE_MIGRATION_V1_ORIGIN } from './surfaceMigrationHistory';
import { readRevisionFile, verifyBootstrapApproval } from './trustedRevision';

import type { GithubEventPolicy } from './githubEventSchema';

export { SURFACE_MIGRATION_V1_ORIGIN } from './surfaceMigrationHistory';

type SurfaceMigrationRevisions = {
  base: string;
  head: string;
  eventPolicy?: GithubEventPolicy;
};

type SurfaceV1Artifacts = {
  inventory: string;
  baseline: string;
  legacy: string;
};

type SurfaceMigrationOrigin = {
  kind: 'approved-bootstrap-origin';
  staticBaseSha: string;
  observationBaseSha: string;
};

/** 初回公開だけ、既存M1のイベント承認を再検証して固定v1祖先へ進む。 */
export const resolveSurfaceMigrationOrigin = ({
  root,
  revisions,
  artifacts,
  bootstrapApproval,
  coreBaselineDigest,
}: {
  root: string;
  revisions: SurfaceMigrationRevisions;
  artifacts: SurfaceV1Artifacts;
  bootstrapApproval?: string;
  coreBaselineDigest: string;
}): SurfaceMigrationOrigin => {
  const { base, head, eventPolicy } = revisions;
  if (
    eventPolicy &&
    (eventPolicy.head !== head ||
      eventPolicy.staticBase.kind !== 'comparison' ||
      eventPolicy.staticBase.sha !== base)
  )
    throw new Error('UI初期移行には履歴比較のある固定イベントが必要です。');
  const staticBaseSha = assertGitCommit(root, base);
  const v1Artifacts = [
    artifacts.inventory,
    artifacts.baseline,
    artifacts.legacy,
  ];
  const present = v1Artifacts.filter(
    (path) => !isNil(readRevisionFile(root, staticBaseSha, path)),
  ).length;
  if (present === v1Artifacts.length)
    throw new Error(
      'UI初期移行は終わっています。比較元にUI不足と移行履歴がありません。',
    );
  if (present !== 0)
    throw new Error('UI初期移行の比較元でv1成果物が部分欠落しています。');
  if (eventPolicy?.event === 'pull_request')
    verifyBootstrapApproval(
      { base: staticBaseSha, head, digest: coreBaselineDigest },
      bootstrapApproval,
    );
  else throw new Error('UI初期移行の静的比較元にv1成果物がありません。');
  const observationBaseSha = assertGitCommit(root, SURFACE_MIGRATION_V1_ORIGIN);
  gitRead(root, ['merge-base', '--is-ancestor', observationBaseSha, head]);
  return {
    kind: 'approved-bootstrap-origin',
    staticBaseSha,
    observationBaseSha,
  };
};

export type {
  SurfaceMigrationOrigin,
  SurfaceMigrationRevisions,
  SurfaceV1Artifacts,
};
