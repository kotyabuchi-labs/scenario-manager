import { z } from 'zod';

import { SCENARIO_LIST_PAGE_SIZE } from '@/app/(main)/scenarios/listQuery';

/** 検索の1回の取得で返す範囲。件数は一覧の1ページ分まで */
export const scenarioSearchPageSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(SCENARIO_LIST_PAGE_SIZE)
    .default(SCENARIO_LIST_PAGE_SIZE),
  offset: z.coerce.number().int().min(0).default(0),
});
