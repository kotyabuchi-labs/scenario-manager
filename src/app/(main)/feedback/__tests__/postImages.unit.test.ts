import { isNil } from 'ramda';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createFeedback,
  deleteFeedback,
  getSavedFeedback,
  hasElementImage,
} from '../adapter';

import { getAppLogger } from '@/lib/logger';
import { deleteFeedbackImages } from '@/lib/storage/feedbackImages';
import { err, ok } from '@/types/result';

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
vi.mock('@/lib/storage/feedbackImages', () => ({
  deleteFeedbackImages: vi.fn(),
}));

const SCREENSHOT_KEY =
  'feedback-screenshots/1735689600000-123e4567-e89b-42d3-a456-426614174000.png';

beforeEach(() => {
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe('createFeedback', () => {
  const args = {
    p_feedback_id: 'test-feedback-id',
    p_category: 'BUG',
    p_title: '題名',
    p_description: '詳細',
  } as const;

  it('投稿と要素をまとめて保存する関数へ、渡した値をそのまま送る', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    expect(await createFeedback(args)).toEqual(ok(undefined));
    const [url, request] = fetchMock.mock.calls[0] ?? [];
    expect(new URL(String(url)).pathname).toBe('/rest/v1/rpc/create_feedback');
    expect(JSON.parse(String(request?.body))).toEqual(args);
  });

  it('DBが拒んだときも、応答が途切れたときも、失敗を返す', async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json({ message: '制約違反' }, { status: 400 }),
      )
      .mockRejectedValueOnce(new Error('接続の切断'));

    expect(await createFeedback(args)).toEqual(err(new Error('制約違反')));
    expect(await createFeedback(args)).toMatchObject({ success: false });
  });
});

describe('getSavedFeedback', () => {
  it.each([
    { user_id: 'author', screenshot_url: null },
    null,
  ])('投稿者とスクリーンショットを返し、投稿が無ければ null を返す (%o)', async (row) => {
    fetchMock.mockResolvedValueOnce(Response.json(isNil(row) ? [] : [row]));

    expect(await getSavedFeedback('test-feedback-id')).toEqual(ok(row));
  });

  it('照会に失敗したら、無いとは答えずに失敗を返す', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ message: '照会エラー' }, { status: 500 }),
    );

    expect(await getSavedFeedback('test-feedback-id')).toEqual(
      err(new Error('照会エラー')),
    );
  });
});

describe('hasElementImage', () => {
  it.each([
    [[{ has_image: true }], true],
    [[{ has_image: false }], false],
    // 要素の無い投稿か、読む権限が無い
    [[], false],
  ])('読める要素の行に画像があるかを返す (%o)', async (rows, expected) => {
    fetchMock.mockResolvedValueOnce(Response.json(rows));

    expect(await hasElementImage('test-feedback-id')).toEqual(ok(expected));
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe('/rest/v1/feedback_elements');
    expect(url.searchParams.get('feedback_id')).toBe('eq.test-feedback-id');
  });

  it(
    '照会に失敗したら、無いとは答えずに失敗を返し、投稿のIDと原因をログに残す',
    { meta: { commonEvidence: ['feedback-element-image-lookup-failure'] } },
    async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'feedback']), 'error');
      fetchMock.mockResolvedValueOnce(
        Response.json({ message: '照会エラー' }, { status: 500 }),
      );

      expect(await hasElementImage('test-feedback-id')).toEqual(
        err(new Error('要素の画像を確認できませんでした')),
      );
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        'test-feedback-id',
        expect.objectContaining({ message: '照会エラー' }),
      );
    },
  );
});

describe('deleteFeedbackの画像の削除', () => {
  const feedbackId = 'test-feedback-id';
  const userId = 'test-user-id';
  const elementKey = 'feedback-elements/test-feedback-id';
  const removeImages = vi.mocked(deleteFeedbackImages);

  const mockFeedback = (key: string | null, status = 'NEW') =>
    fetchMock.mockResolvedValueOnce(
      Response.json([{ user_id: userId, status, screenshot_url: key }]),
    );

  beforeEach(() => {
    removeImages.mockReset();
    removeImages.mockResolvedValue(ok(undefined));
  });

  it('画像をまとめて消してから、投稿を消す', async () => {
    mockFeedback(SCREENSHOT_KEY).mockResolvedValueOnce(
      Response.json([{ feedback_id: feedbackId }]),
    );

    expect(await deleteFeedback(feedbackId, userId)).toEqual(ok(undefined));
    expect(removeImages).toHaveBeenCalledExactlyOnceWith([
      elementKey,
      SCREENSHOT_KEY,
    ]);
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('DELETE');
    expect(removeImages.mock.invocationCallOrder[0]).toBeLessThan(
      fetchMock.mock.invocationCallOrder[1] ?? 0,
    );
  });

  it('画像を消したあとは、運営が状態を変えていても投稿を消す', async () => {
    mockFeedback(null).mockResolvedValueOnce(
      Response.json([{ feedback_id: feedbackId }]),
    );

    expect(await deleteFeedback(feedbackId, userId)).toEqual(ok(undefined));
    const condition = new URL(String(fetchMock.mock.calls[1]?.[0]))
      .searchParams;
    expect(condition.get('feedback_id')).toBe(`eq.${feedbackId}`);
    expect(condition.get('user_id')).toBe(`eq.${userId}`);
    expect(condition.has('status')).toBe(false);
  });

  it('スクリーンショットの無い投稿でも、要素の画像を消す', async () => {
    mockFeedback(null).mockResolvedValueOnce(
      Response.json([{ feedback_id: feedbackId }]),
    );

    expect(await deleteFeedback(feedbackId, userId)).toEqual(ok(undefined));
    expect(removeImages).toHaveBeenCalledExactlyOnceWith([elementKey]);
  });

  it('ほかの投稿の要素の画像をスクリーンショットとして指していても、その画像は消さない', async () => {
    mockFeedback('feedback-elements/another-feedback-id').mockResolvedValueOnce(
      Response.json([{ feedback_id: feedbackId }]),
    );

    expect(await deleteFeedback(feedbackId, userId)).toEqual(ok(undefined));
    expect(removeImages).toHaveBeenCalledExactlyOnceWith([elementKey]);
  });

  it('画像を消せなければ、投稿を消さずに失敗を返す', async () => {
    mockFeedback(SCREENSHOT_KEY);
    removeImages.mockResolvedValueOnce(err(new Error('R2削除エラー')));

    expect(await deleteFeedback(feedbackId, userId)).toEqual(
      err(new Error('R2削除エラー')),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['他人の投稿', 'NEW', 'another-user-id'],
    ['受付中でない投稿', 'TRIAGED', userId],
  ])('%sなら、画像に触れずに拒否する', async (_, status, operator) => {
    mockFeedback(SCREENSHOT_KEY, status);

    expect(await deleteFeedback(feedbackId, operator)).toMatchObject({
      success: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(removeImages).not.toHaveBeenCalled();
  });

  it.each([
    ['DBがエラーを返した', { message: 'DB削除エラー' }, 500, 'DB削除エラー'],
    // 更新系の maybeSingle は、行が無いと空の配列ではなくこのエラーを受け取る
    [
      '対象の行が無かった',
      { code: 'PGRST116', details: 'The result contains 0 rows' },
      406,
      'フィードバックを削除できませんでした',
    ],
  ])('投稿の削除で%sときは、失敗を返す', async (_, body, status, message) => {
    mockFeedback(SCREENSHOT_KEY).mockResolvedValueOnce(
      Response.json(body, { status }),
    );

    expect(await deleteFeedback(feedbackId, userId)).toEqual(
      err(new Error(message)),
    );
  });
});
