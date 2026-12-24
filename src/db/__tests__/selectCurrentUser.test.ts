import { describe, expect, it, vi } from 'vitest';

import { selectCurrentUser } from '../helpers';

import type { Database } from '../types';

// クエリは実SDKで組み立て、リクエストをテストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

describe('selectCurrentUser', () => {
  it('接続が切れたときに API の入口が取り直せるよう、GET で送る', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json([{ user_id: 'user-1' }]),
    );
    const supabase = createClient<Database>(
      'https://supabase.example.test',
      'test-key',
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch },
      },
    );

    const { data } = await selectCurrentUser(supabase)
      .select('user_id')
      .maybeSingle();

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(new URL(String(url)).pathname).toBe('/rest/v1/rpc/get_current_user');
    expect(init?.method).toBe('GET');
    expect(data).toEqual({ user_id: 'user-1' });
  });
});
