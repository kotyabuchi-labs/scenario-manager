import { isNil } from 'ramda';
import { z } from 'zod';

import { SHARED_TEMPLATE_NOT_FOUND_MESSAGE } from './messages';

import { parseShareId } from '@/lib/channelTemplates/shareId';
import { ulidSchema } from '@/lib/ulidSchema';

/** 保存する先。新しく作るときは、まだ版が無いので updatedAt を null にする */
export const templateTargetSchema = z.object({
  templateId: ulidSchema,
  updatedAt: z.string().datetime({ offset: true }).nullable(),
});

/** 取り込むテンプレートの指定。共有リンクか ID */
export const shareInputSchema = z.object({
  input: z
    .string()
    .trim()
    .min(1, 'リンクか ID を入力してください')
    .refine((value) => value === '' || !isNil(parseShareId(value)), {
      message: SHARED_TEMPLATE_NOT_FOUND_MESSAGE,
    }),
});

export type ShareInput = z.infer<typeof shareInputSchema>;

export type TemplateTarget = z.infer<typeof templateTargetSchema>;
