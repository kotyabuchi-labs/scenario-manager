import { z } from 'zod';

import { ulidSchema } from '@/lib/ulidSchema';

export const withdrawalSchema = z.object({
  /** 退会の受付番号。応答が届かずに送り直したときに、済んだかを確かめるのに使う */
  withdrawalId: ulidSchema,
  /** 中止になると確認で見せたセッション */
  confirmedCancelIds: z.array(ulidSchema),
});

export type WithdrawalInput = z.infer<typeof withdrawalSchema>;
