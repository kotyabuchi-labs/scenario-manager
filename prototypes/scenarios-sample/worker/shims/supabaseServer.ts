import { createServerClient } from '@supabase/ssr';

import { requestContext } from '../context';
import { cookies } from './headers';

import type { Database } from '@/db/types';

/**
 * src/lib/supabase/server.ts の代わり。権限は今と同じ（利用者の Cookie の JWT と公開鍵で、RLS が効く）。
 * 違うのは、1つの要求の中で接続を使い回すことだけ。
 */
export const createDbClient = async ({
  sessionId = '',
}: {
  sessionId?: string;
} = {}) => {
  const clients = requestContext().var.dbClients;
  const known = clients.get(sessionId);
  if (known !== undefined) return known;
  const store = await cookies();
  const client = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    {
      global: {
        headers: sessionId === '' ? {} : { 'x-session-id': sessionId },
      },
      cookies: {
        getAll: () => store.getAll(),
        setAll: (items) => {
          for (const { name, value, options } of items)
            store.set(name, value, { ...options, sameSite: 'lax' });
        },
      },
    },
  );
  clients.set(sessionId, client);
  return client;
};
export const createClient = async () => createDbClient();
