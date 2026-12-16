import { isNil } from 'ramda';
import { z } from 'zod';

import { createHash } from 'node:crypto';

const approvalEntrySchema = z.strictObject({
  digest: z.string().regex(/^[a-f0-9]{64}$/u),
  note: z.string().max(200).optional(),
});
const approvalSchema = z.array(approvalEntrySchema);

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

const buildApprovalRequest = (additions: PendingAdditions) => ({
  entry: { digest: pendingAdditionsDigest(additions), note: '' },
  core: orderedKeys(additions.core),
  surface: orderedKeys(additions.surface),
});

type ApprovalFailureReason = 'missing' | 'invalid' | 'unmatched';

/** 失敗の理由と、管理者に提示できる承認依頼を保持する。 */
export class LedgerRebaselineApprovalError extends Error {
  constructor(
    readonly reason: ApprovalFailureReason,
    readonly request: ReturnType<typeof buildApprovalRequest>,
  ) {
    super('台帳に追加された保留診断に一致する作り直し承認がありません。');
    this.name = 'LedgerRebaselineApprovalError';
  }
}

/** 増えた保留がある場合にだけ、環境から渡された承認と照合する。 */
export const verifyLedgerRebaselineApproval = (
  additions: PendingAdditions,
  raw: string | undefined,
) => {
  if (!additions.core.length && !additions.surface.length) return;
  const request = buildApprovalRequest(additions);
  if (isNil(raw) || !raw.trim())
    throw new LedgerRebaselineApprovalError('missing', request);

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new LedgerRebaselineApprovalError('invalid', request);
  }
  const approved = approvalSchema.safeParse(value);
  if (!approved.success)
    throw new LedgerRebaselineApprovalError('invalid', request);

  const digests = new Set(approved.data.map(({ digest }) => digest));
  if (!digests.size)
    throw new LedgerRebaselineApprovalError('missing', request);
  if (!digests.has(request.entry.digest))
    throw new LedgerRebaselineApprovalError('unmatched', request);
};
