import { z } from 'zod';

import { extractValues, SessionVisibilities } from '@/db/enum';

export const sessionVisibilitySchema = z.enum(
  extractValues(SessionVisibilities),
  { message: '公開範囲を選択してください' },
);
