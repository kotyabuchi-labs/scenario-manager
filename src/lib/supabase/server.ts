import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { isNil } from 'ramda';

import type { Database } from '@/db/types';

type CookieStore = Awaited<ReturnType<typeof cookies>>;

const createCookieClient = (
  cookieStore: CookieStore,
  headers: Record<string, string>,
) => {
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    {
      global: { headers },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Componentから呼ばれた場合、setCookieが使えないため無視
          }
        },
      },
    },
  );
};

/**
 * 認証付きSupabaseサーバークライアント
 * Cookie経由でユーザーセッションを管理する
 */
export const createClient = async () => {
  return createCookieClient(await cookies(), {});
};

/** 開くセッションの ID を DB に伝えるヘッダー。DB の requested_session_id が読む */
const SESSION_ID_HEADER = 'x-session-id';

/**
 * データアクセス用Supabaseサーバークライアント
 * 認証付きクライアントと同じだが、命名で用途を明確にする。
 * sessionId は、利用者が URL で開いたセッションの読み出しと、そこへの申請でだけ渡す。
 * 渡すと、URL を知っている人だけのセッションも、その1件は読める
 */
export const createDbClient = async ({
  sessionId,
}: {
  sessionId?: string;
} = {}) => {
  return createCookieClient(
    await cookies(),
    isNil(sessionId) ? {} : { [SESSION_ID_HEADER]: sessionId },
  );
};
