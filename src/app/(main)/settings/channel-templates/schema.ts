import { isNil } from 'ramda';
import { z } from 'zod';

import { SHARED_TEMPLATE_NOT_FOUND_MESSAGE } from './messages';

import { parseShareId } from '@/lib/channelTemplates/shareId';
import { isValidUlid } from '@/lib/validateUlid';

/** 保存する先。新しく作るときは、まだ版が無いので updatedAt を null にする */
export const templateTargetSchema = z.object({
  templateId: z.string().refine((value) => isValidUlid(value)),
  updatedAt: z.string().datetime({ offset: true }).nullable(),
});

/** 取り込むテンプレートの指定。ID か共有リンク */
export const shareInputSchema = z.object({
  input: z
    .string()
    .trim()
    .min(1, 'ID か共有リンクを入力してください')
    .refine((value) => value === '' || !isNil(parseShareId(value)), {
      message: SHARED_TEMPLATE_NOT_FOUND_MESSAGE,
    }),
});

export type ShareInput = z.infer<typeof shareInputSchema>;

export type TemplateTarget = z.infer<typeof templateTargetSchema>;
