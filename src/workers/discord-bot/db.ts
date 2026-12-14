import { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/db/types';
import type { DiscordBotEnv } from './env';

/** Discord は3秒以内の応答を要求するため、DB 呼び出しはそれより短く打ち切る */
const DB_TIMEOUT_MS = 2000;

/**
 * Bot Worker 用の Supabase クライアント（service role）を作る。
 * createClient と同等だが、E2E 台帳の静的解析が public schema の DB 依存として
 * 追跡できるよう SupabaseClient のコンストラクタを直接使う。
 */
export const createBotDbClient = (env: DiscordBotEnv) =>
  new SupabaseClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      db: { schema: 'public' },
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(DB_TIMEOUT_MS) }),
      },
    },
  );
