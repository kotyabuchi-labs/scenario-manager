import { z } from 'zod';

import type { UserSummary } from './actions';

/** 選んだ利用者は ID だけでは表示できないので、ログインし直すまで名前と画像も一緒に残す */
export const userSummarySchema = z.object({
  user_id: z.string(),
  user_name: z.string(),
  nickname: z.string(),
  image: z.string().nullable(),
}) satisfies z.ZodType<UserSummary>;
