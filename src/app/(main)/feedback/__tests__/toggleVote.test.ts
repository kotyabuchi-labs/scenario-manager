import { afterEach, describe, expect, it, vi } from 'vitest';

import { setFeedbackVote } from '../adapter';

import { createDbClient } from '@/lib/supabase/server';
import { ok } from '@/types/result';

import type { Database } from '@/db/types';

// クエリは実SDKで組み立て、すべてのリクエストを各テストのfetchで受ける。
const { createClient } = await vi.importActual<
  typeof import('@supabase/supabase-js')
>('@supabase/supabase-js');

vi.mock('@/lib/supabase/server', () => ({ createDbClient: vi.fn() }));

const FEEDBACK_ID = 'test-feedback-id';
const USER_ID = 'test-user-id';

const mockDbFetch = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.mocked(createDbClient).mockResolvedValue(
    createClient<Database>('https://supabase.example.test', 'test-key', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch },
    }),
  );
  return fetch;
};

const requestOf = (fetch: ReturnType<typeof mockDbFetch>, index: number) => {
  const [url, init] = fetch.mock.calls[index] ?? [];
  return {
    method: init?.method ?? 'GET',
    params: new URL(String(url)).searchParams,
    body: init?.body,
    prefer: new Headers(init?.headers).get('prefer'),
  };
};

// 1人1票（要件 feedback.vote.one-per-user）。
// 2件目が入らないことは feedback_votes の主キーが保証する。ここでは、応答が途切れて送り直しても
// 投票が裏返らないよう、送られた状態にするだけの要求になっていることを確かめる。
describe('setFeedbackVote', () => {
  afterEach(() => {
    vi.mocked(createDbClient).mockReset();
  });

  it('取り消しは、本人の票だけを削除する', async () => {
    const fetch = mockDbFetch().mockResolvedValueOnce(
      new Response(null, { status: 204 }),
    );

    expect(await setFeedbackVote(FEEDBACK_ID, USER_ID, false)).toEqual(
      ok(undefined),
    );
    expect(fetch).toHaveBeenCalledOnce();

    const remove = requestOf(fetch, 0);
    expect(remove.method).toBe('DELETE');
    expect(remove.params.get('feedback_id')).toBe(`eq.${FEEDBACK_ID}`);
    expect(remove.params.get('user_id')).toBe(`eq.${USER_ID}`);
  });

  it('投票は、もう票があれば何も変えない書き方で1件だけ足す', async () => {
    const fetch = mockDbFetch().mockResolvedValueOnce(
      new Response(null, { status: 201 }),
    );

    expect(await setFeedbackVote(FEEDBACK_ID, USER_ID, true)).toEqual(
      ok(undefined),
    );
    expect(fetch).toHaveBeenCalledOnce();

    const insert = requestOf(fetch, 0);
    expect(insert.method).toBe('POST');
    expect(insert.prefer).toContain('resolution=ignore-duplicates');
    expect(insert.params.get('on_conflict')).toBe('feedback_id,user_id');
    expect(JSON.parse(String(insert.body))).toEqual({
      feedback_id: FEEDBACK_ID,
      user_id: USER_ID,
    });
  });
});
