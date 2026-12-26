import { z } from 'zod';

import { PUBLIC_SEARCH_KEYWORD_MAX_LENGTH } from '@/app/(main)/sessions/publicSearchKeyword';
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
    /** フォロー中の主催者の募集だけにするか */
    following: z.boolean(),
    q: z
      .string()
      .max(
        PUBLIC_SEARCH_KEYWORD_MAX_LENGTH,
        `キーワードは${PUBLIC_SEARCH_KEYWORD_MAX_LENGTH}文字以内で入力してください`,
      ),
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

/** URL の条件を API が受け付けず、一覧を取得できないときの案内。 */
export const INVALID_SEARCH_MESSAGE = `この検索条件では一覧を表示できません。キーワード（${PUBLIC_SEARCH_KEYWORD_MAX_LENGTH}文字以内）や開催日などの条件を見直してください。`;

export type SearchFormValues = z.infer<typeof searchFormSchema>;

/** 条件を何も選んでいない状態。 */
export const DEFAULT_SEARCH_FORM_VALUES: SearchFormValues = {
  systems: [],
  phases: [...PUBLIC_SEARCH_PHASES],
  dateFrom: '',
  dateTo: '',
  following: false,
  q: '',
};
