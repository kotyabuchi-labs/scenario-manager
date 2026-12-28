import { isNil } from 'ramda';
import { z } from 'zod';

import { REVIEW_SORT_OPTIONS } from '@/app/(main)/scenarios/[id]/interface';
import { isValidUlid } from '@/lib/validateUlid';

const ulidSchema = z.string().refine((value) => isValidUlid(value));

/** 並び順と、続きを読むときに最後に表示していたレビューの並びの値 */
export const reviewListRequestSchema = z
  .object({
    scenarioId: ulidSchema,
    sort: z.enum(REVIEW_SORT_OPTIONS).default('newest'),
    afterId: ulidSchema.optional(),
    // DB の created_at は時差を持たない。列を timestamptz に変えると時差が付くので、両方を受け取る
    afterCreatedAt: z
      .string()
      .datetime({ local: true, offset: true })
      .optional(),
    /** 評価の無いレビューの続きを読むときは送らない */
    afterRating: z.coerce.number().int().min(1).max(5).optional(),
  })
  .refine(
    ({ afterId, afterCreatedAt, afterRating }) =>
      isNil(afterId) === isNil(afterCreatedAt) &&
      (isNil(afterRating) || !isNil(afterId)),
  )
  .transform(({ scenarioId, sort, afterId, afterCreatedAt, afterRating }) => ({
    scenarioId,
    sort,
    cursor:
      isNil(afterId) || isNil(afterCreatedAt)
        ? null
        : {
            userReviewId: afterId,
            createdAt: afterCreatedAt,
            rating: afterRating ?? null,
          },
  }));
