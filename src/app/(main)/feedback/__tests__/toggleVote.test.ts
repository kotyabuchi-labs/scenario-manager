import { afterEach, describe, expect, it, vi } from 'vitest';

import { toggleFeedbackVote } from '../adapter';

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
  };
};

// 1人1票（要件 feedback.vote.one-per-user）。
// 2件目が入らないことは feedback_votes の主キーが保証するので、ここでは
// 投票済みなら取り消すだけで追加しない、というトグルの分岐を確かめる。
describe('toggleFeedbackVote', () => {
  afterEach(() => {
    vi.mocked(createDbClient).mockReset();
  });

  it('投票済みなら本人の投票だけを削除し、新しい投票は追加しない', async () => {
    const fetch = mockDbFetch()
      .mockResolvedValueOnce(Response.json([{ feedback_id: FEEDBACK_ID }]))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    expect(await toggleFeedbackVote(FEEDBACK_ID, USER_ID)).toEqual(ok(false));
    expect(fetch).toHaveBeenCalledTimes(2);

    const remove = requestOf(fetch, 1);
    expect(remove.method).toBe('DELETE');
    expect(remove.params.get('feedback_id')).toBe(`eq.${FEEDBACK_ID}`);
    expect(remove.params.get('user_id')).toBe(`eq.${USER_ID}`);
  });

  it('未投票なら投票を1件だけ追加する', async () => {
    const fetch = mockDbFetch()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));

    expect(await toggleFeedbackVote(FEEDBACK_ID, USER_ID)).toEqual(ok(true));
    expect(fetch).toHaveBeenCalledTimes(2);

    const read = requestOf(fetch, 0);
    expect(read.params.get('feedback_id')).toBe(`eq.${FEEDBACK_ID}`);
    expect(read.params.get('user_id')).toBe(`eq.${USER_ID}`);

    const insert = requestOf(fetch, 1);
    expect(insert.method).toBe('POST');
    expect(JSON.parse(String(insert.body))).toEqual({
      feedback_id: FEEDBACK_ID,
      user_id: USER_ID,
    });
  });
});
