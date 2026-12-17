import { isNil } from 'ramda';
import { z } from 'zod';

import { SurfacePendingSubsetError } from './surfacePendingDiagnostic';

import { createHash } from 'node:crypto';

import type { SurfacePendingItem } from './surfaceMigrationSchema';

const approvalEntrySchema = z.strictObject({
  digest: z.string().regex(/^[a-f0-9]{64}$/u),
  note: z.string().max(200).optional(),
});
const approvalSchema = z.array(approvalEntrySchema);

export const LEDGER_REBASELINE_APPROVAL_MISMATCH =
  'LEDGER_REBASELINE_APPROVAL_MISMATCH';

export const approvalRequestSchema = z.strictObject({
  // 依頼の note は空欄にして、登録済みのメモを出力に含めない。
  entry: approvalEntrySchema.extend({ note: z.literal('') }),
  core: z.array(z.string().min(1)),
  surface: z.array(z.string().min(1)),
});

export const approvalFailureReasonSchema = z.enum([
  'missing',
  'invalid',
  'unmatched',
]);

type ApprovalRequest = z.infer<typeof approvalRequestSchema>;
type ApprovalFailureReason = z.infer<typeof approvalFailureReasonSchema>;

type PendingAdditions = {
  core: readonly string[];
  surface: readonly string[];
};

const orderedKeys = (keys: readonly string[]) => [...new Set(keys)].sort();

/** 比較元に無かった保留キーの集合から、承認の digest を作る。 */
export const pendingAdditionsDigest = ({ core, surface }: PendingAdditions) =>
  createHash('sha256')
    .update(
      `${JSON.stringify({
        schemaVersion: 1,
        core: orderedKeys(core),
        surface: orderedKeys(surface),
      })}\n`,
    )
    .digest('hex');

/** 増えた保留キーから、管理者に提示する承認依頼を作る。 */
export const buildApprovalRequest = (
  additions: PendingAdditions,
): ApprovalRequest => ({
  entry: { digest: pendingAdditionsDigest(additions), note: '' },
  core: orderedKeys(additions.core),
  surface: orderedKeys(additions.surface),
});

/** 失敗の理由と、管理者に提示できる承認依頼を保持する。 */
export class LedgerRebaselineApprovalError extends Error {
  readonly #surfacePendingError: SurfacePendingSubsetError | undefined;

  constructor(
    readonly reason: ApprovalFailureReason,
    readonly request: ApprovalRequest,
    surfaceItems: readonly SurfacePendingItem[] = [],
  ) {
    const deficiencies = surfaceItems.filter(
      ({ category }) => category === 'deficiency',
    );
    const pendingError = deficiencies.length
      ? new SurfacePendingSubsetError(
          deficiencies,
          new Map(
            deficiencies.map(
              (item) => [item, 'UI_SURFACE_DEFICIENCY_UNAPPROVED'] as const,
            ),
          ),
        )
      : undefined;
    super(
      isNil(pendingError)
        ? LEDGER_REBASELINE_APPROVAL_MISMATCH
        : `${LEDGER_REBASELINE_APPROVAL_MISMATCH}: ${pendingError.message}`,
    );
    this.name = 'LedgerRebaselineApprovalError';
    this.#surfacePendingError = pendingError;
  }

  get surfacePendingError() {
    return this.#surfacePendingError;
  }
}

/** 増えた保留がある場合にだけ、環境から渡された承認と照合する。 */
export const verifyLedgerRebaselineApproval = (
  additions: PendingAdditions,
  raw: string | undefined,
  surfaceItems: readonly SurfacePendingItem[] = [],
) => {
  if (!additions.core.length && !additions.surface.length) return;
  const request = buildApprovalRequest(additions);
  if (isNil(raw) || !raw.trim())
    throw new LedgerRebaselineApprovalError('missing', request, surfaceItems);

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new LedgerRebaselineApprovalError('invalid', request, surfaceItems);
  }
  const approved = approvalSchema.safeParse(value);
  if (!approved.success)
    throw new LedgerRebaselineApprovalError('invalid', request, surfaceItems);

  const digests = new Set(approved.data.map(({ digest }) => digest));
  if (!digests.size)
    throw new LedgerRebaselineApprovalError('missing', request, surfaceItems);
  if (!digests.has(request.entry.digest))
    throw new LedgerRebaselineApprovalError('unmatched', request, surfaceItems);
};
