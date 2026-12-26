import { z } from 'zod';

import { PUBLIC_SEARCH_KEYWORD_MAX_LENGTH } from '@/app/(main)/sessions/publicSearchKeyword';
import { publicSessionPhaseSchema } from '@/app/(main)/sessions/publicSearchPhases';
import { DEFAULT_PUBLIC_PHASES } from '@/app/(main)/sessions/searchParams';

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
    );
  });

const splitList = (value: string) => value.split(',').filter(Boolean);

export const publicSessionSearchSchema = z
  .object({
    systems: z
      .string()
      .transform(splitList)
      .pipe(z.array(z.string()).max(100))
      .optional(),
    phases: z
      .string()
      .transform(splitList)
      .pipe(z.array(publicSessionPhaseSchema))
      .default(DEFAULT_PUBLIC_PHASES),
    dateFrom: dateSchema.optional(),
    dateTo: dateSchema.optional(),
    q: z.string().max(PUBLIC_SEARCH_KEYWORD_MAX_LENGTH).optional(),
    following: z.stringbool().default(false),
    sort: z
      .enum(['date_asc', 'created_desc', 'seats_desc'])
      .default('date_asc'),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).max(10000).default(0),
  })
  .refine(
    (value) =>
      !value.dateFrom || !value.dateTo || value.dateFrom <= value.dateTo,
  );
