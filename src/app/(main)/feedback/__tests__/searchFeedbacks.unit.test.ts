import { beforeEach, describe, expect, it, vi } from 'vitest';

import { searchFeedbacks } from '../adapter';

import type { Database } from '@/db/types';

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn<typeof fetch>() }));
vi.mock('@/lib/supabase/server', async () => {
  const { createClient } = await vi.importActual<
    typeof import('@supabase/supabase-js')
  >('@supabase/supabase-js');
  return {
    createDbClient: async () =>
      createClient<Database>('http://localhost:9999', 'test-key', {
        global: { fetch: fetchMock },
        auth: { persistSession: false, autoRefreshToken: false },
      }),
  };
});
const row = {
  feedback_id: 'feedback-1',
  title: '対象',
  vote_count: 1,
  comment_count: 0,
  user: { user_id: 'author', nickname: '投稿者', image: null },
};
const response = (rows: unknown, status = 200) =>
  new Response(JSON.stringify(rows), {
    status,
    headers: { 'content-range': '0-0/1', 'content-type': 'application/json' },
  });

describe('searchFeedbacks の投票取得', () => {
  beforeEach(() => fetchMock.mockReset());
  it('投票取得の失敗を未投票の成功に変換しない', async () => {
    fetchMock
      .mockResolvedValueOnce(response([row]))
      .mockResolvedValueOnce(response({ message: 'votes failed' }, 400));
    const result = await searchFeedbacks({}, 'votes', 20, 0, 'viewer');
    expect(result.success).toBe(false);
    if (result.success) throw new Error('失敗を期待');
    expect(result.error.message).toBe('votes failed');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('本人の投票を取得し検索結果に反映する', async () => {
    fetchMock
      .mockResolvedValueOnce(response([row]))
      .mockResolvedValueOnce(response([{ feedback_id: row.feedback_id }]));
    const result = await searchFeedbacks({}, 'votes', 20, 0, 'viewer');
    expect(result.success).toBe(true);
    if (!result.success) throw result.error;
    expect(result.data.feedbacks[0]?.hasVoted).toBe(true);
    const url = new URL(String(fetchMock.mock.calls[1]?.[0]));
    expect(url.pathname).toBe('/rest/v1/feedback_votes');
    expect(url.searchParams.get('user_id')).toBe('eq.viewer');
  });
  it('匿名検索では投票を問い合わせない', async () => {
    fetchMock.mockResolvedValueOnce(response([row]));
    const result = await searchFeedbacks({});
    expect(result.success).toBe(true);
    if (!result.success) throw result.error;
    expect(result.data.feedbacks[0]?.hasVoted).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
