import { z } from 'zod';

import { isValidUlid } from '@/lib/validateUlid';

/** 保存する先。新しく作るときは、まだ版が無いので updatedAt を null にする */
export const templateTargetSchema = z.object({
  templateId: z.string().refine((value) => isValidUlid(value)),
  updatedAt: z.string().datetime({ offset: true }).nullable(),
});

export type TemplateTarget = z.infer<typeof templateTargetSchema>;
