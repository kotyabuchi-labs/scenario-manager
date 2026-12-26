import { PostgrestClient } from '@supabase/postgrest-js';

import type { Database } from '@/db/types';
import type { DiscordBotEnv } from './env';

/** Discord は3秒以内の応答を要求するため、DB 呼び出しはそれより短く打ち切る */
const DB_TIMEOUT_MS = 2000;

/**
 * Bot Worker 用の DB クライアント（service role）を作る。
 * Bot は DB しか使わない。SupabaseClient は認証・Realtime・Storage のクライアントも一緒に作り、
 * 起動直後の CPU 時間（Workers 無料プランは1回10ミリ秒）を使うため、DB だけのクライアントを使う。
 */
export const createBotDbClient = (env: DiscordBotEnv) =>
  new PostgrestClient<Database>(new URL('/rest/v1', env.SUPABASE_URL).href, {
    schema: 'public',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    },
    fetch: (input, init) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(DB_TIMEOUT_MS) }),
  });
