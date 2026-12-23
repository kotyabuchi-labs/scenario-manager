import { z } from 'zod';

import {
  PUBLIC_SEARCH_PHASES,
  publicSessionPhaseSchema,
} from '@/app/(main)/sessions/publicSearchPhases';

export const searchFormSchema = z
  .object({
    systems: z.array(z.string()),
    phases: z.array(publicSessionPhaseSchema),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
    q: z.string(),
  })
  .refine(
    (data) => {
      // 終了日のみが入力されている場合はエラー
      if (!data.dateFrom && data.dateTo) {
        return false;
      }
      // 開始日が終了日より後の場合はエラー
      if (data.dateFrom && data.dateTo && data.dateFrom > data.dateTo) {
        return false;
      }
      return true;
    },
    {
      message: '開催日の範囲が正しくありません',
      path: ['dateFrom'],
    },
  );

export type SearchFormValues = z.infer<typeof searchFormSchema>;

/** 条件を何も選んでいない状態。 */
export const DEFAULT_SEARCH_FORM_VALUES: SearchFormValues = {
  systems: [],
  phases: [...PUBLIC_SEARCH_PHASES],
  dateFrom: '',
  dateTo: '',
  q: '',
};
