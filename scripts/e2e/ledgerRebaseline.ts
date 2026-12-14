import { z } from 'zod';

import { gitShaSchema } from './gitObjects';

const digestSchema = z.string().regex(/^[a-f0-9]{64}$/u);
const approvalSchema = z.strictObject({
  base: gitShaSchema,
  head: gitShaSchema,
  pendingDigest: digestSchema,
  baselineDigest: digestSchema,
});

/** 承認の形式不正と固定入力との不一致を同じ失敗として扱う。 */
export class LedgerRebaselineApprovalError extends Error {
  constructor() {
    super(
      '台帳の作り直し承認とbase/head/pendingDigest/baselineDigestが一致しません。',
    );
    this.name = 'LedgerRebaselineApprovalError';
  }
}

/** 外部承認を、固定した比較元・HEAD・保存済みのUI保留一覧とcore不足一覧に照合する。 */
export const verifyLedgerRebaselineApproval = (
  expected: z.infer<typeof approvalSchema>,
  raw: string,
) => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new LedgerRebaselineApprovalError();
  }
  const approved = approvalSchema.safeParse(value);
  if (
    !approved.success ||
    approved.data.base !== expected.base ||
    approved.data.head !== expected.head ||
    approved.data.pendingDigest !== expected.pendingDigest ||
    approved.data.baselineDigest !== expected.baselineDigest
  )
    throw new LedgerRebaselineApprovalError();
};

type LedgerRebaselineExpected = z.infer<typeof approvalSchema>;
export type { LedgerRebaselineExpected };
