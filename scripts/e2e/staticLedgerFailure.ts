import { isNil } from 'ramda';

import { writeArtifact } from './ledgerArtifacts';
import {
  LEDGER_REBASELINE_APPROVAL_MISMATCH,
  LedgerRebaselineApprovalError,
} from './ledgerRebaseline';
import { writeProgressStderr } from './progressStderr';
import {
  buildSurfacePendingDiagnostic,
  SurfacePendingSubsetError,
} from './surfacePendingDiagnostic';
import {
  createSurfaceReplayDiagnosticError,
  readSurfaceReplayDiagnostic,
} from './surfaceReplayFailure';

import type { LedgerIssue } from '../../e2e/ledger/schema';
import type { SurfaceAnalysis } from './surfaceSchema';
import type { resolveRevisions } from './trustedRevision';

const LEDGER_CHECK_USAGE =
  '使用法: e2e:ledger:check --base <比較ref>（CIでは引数なし）';

/** UI側の例外で中断したときにも、core側で見つけた不一致を証跡へ渡す。 */
export class StaticCoreIssuesError extends Error {
  constructor(
    readonly coreIssues: LedgerIssue[],
    readonly surfaceError: unknown,
  ) {
    super('core台帳の不一致がある状態でUI台帳の検査が失敗しました。');
    this.name = 'StaticCoreIssuesError';
  }
}

/** 単独CLIの引数検査に限り、固定の使用法を案内する。 */
export class InvalidLedgerCheckArgumentsError extends Error {}

/** 静的検査の失敗を安全な証跡に残し、表示だけの失敗で上書きしない。 */
export const recordStaticLedgerFailure = ({
  root,
  artifactPath,
  error,
  bindings,
  stage,
  revisions,
}: {
  root: string;
  artifactPath: string;
  error: unknown;
  bindings?: SurfaceAnalysis['bindings'] | undefined;
  stage?: 'M1-static';
  revisions?: Awaited<ReturnType<typeof resolveRevisions>>;
}) => {
  const coreIssues =
    error instanceof StaticCoreIssuesError ? error.coreIssues : undefined;
  if (error instanceof StaticCoreIssuesError) error = error.surfaceError;
  const approval =
    error instanceof LedgerRebaselineApprovalError ? error : undefined;
  const pendingError =
    error instanceof SurfacePendingSubsetError
      ? error
      : approval?.surfacePendingError;
  const diagnostic = isNil(pendingError)
    ? undefined
    : buildSurfacePendingDiagnostic(pendingError, bindings);
  const isInvalidArguments = error instanceof InvalidLedgerCheckArgumentsError;
  let failure = 'STATIC_LEDGER_CHECK_FAILED';
  if (!isNil(approval)) failure = LEDGER_REBASELINE_APPROVAL_MISMATCH;
  else if (!isNil(diagnostic)) failure = 'UI_SURFACE_PENDING_ADDED';
  else if (isInvalidArguments) failure = 'INVALID_ARGUMENTS';
  const report = {
    stage,
    status: 'failed',
    ...revisions,
    failure,
    ...(isNil(approval)
      ? {}
      : { reason: approval.reason, approvalRequest: approval.request }),
    ...(isNil(diagnostic) ? {} : { details: diagnostic.details }),
    ...(isNil(coreIssues) ? {} : { coreIssues }),
  };
  writeArtifact(root, artifactPath, `${JSON.stringify(report, null, 2)}\n`);
  writeProgressStderr(
    `[e2e-static] ${JSON.stringify({
      failure,
      artifactPath,
      ...(isNil(approval)
        ? {}
        : {
            reason: approval.reason,
            digest: approval.request.entry.digest,
            addedCore: approval.request.core.length,
            addedSurface: approval.request.surface.length,
          }),
      ...diagnostic?.summary,
      ...(isNil(coreIssues) ? {} : { coreIssues: coreIssues.length }),
      ...(isInvalidArguments ? { usage: LEDGER_CHECK_USAGE } : {}),
    })}\n`,
  );
  if (!isNil(approval)) return approval;
  const surfaceReplay = readSurfaceReplayDiagnostic(error);
  const message = pendingError?.deficiencyMessage;
  return isNil(surfaceReplay)
    ? new Error(message ? `${failure}: ${message}` : failure)
    : createSurfaceReplayDiagnosticError(surfaceReplay);
};
