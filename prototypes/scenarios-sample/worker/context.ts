import { getContext } from 'hono/context-storage';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/db/types';

export type Env = {
  Bindings: { REQUEST_RATE_LIMITER?: RateLimit };
  Variables: { dbClients: Map<string, SupabaseClient<Database>> };
};

/** いま処理している要求 */
export const requestContext = () => getContext<Env>();
