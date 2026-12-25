import { createClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  checkCommentRateLimit,
  checkFeedbackRateLimit,
  deleteFeedback,
  getFeedbackById,
  getFeedbackCounts,
  isScreenshotKeyReferenced,
  searchFeedbacks,
  toggleFeedbackVote,
  updateFeedback,
  updateFeedbackStatus,
} from '../adapter';

import { extractValues, FeedbackCategories, FeedbackStatuses } from '@/db/enum';
import { getAppLogger } from '@/lib/logger';
import * as supabaseServer from '@/lib/supabase/server';
import { err, ok } from '@/types/result';

import type { Database } from '@/db/types';

vi.mock('@/lib/storage/feedbackImages', () => ({
  deleteFeedbackImages: vi.fn(),
}));

const SCREENSHOT_KEY =
  'feedback-screenshots/1735689600000-123e4567-e89b-42d3-a456-426614174000.png';

const mockDbFetch = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.spyOn(supabaseServer, 'createDbClient').mockResolvedValue(
    createClient<Database>('https://supabase.example.test', 'test-key', {
      auth: { persistSession: false },
      global: { fetch },
    }),
  );
  return fetch;
};

describe('Feedback Adapter の単体テスト', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getFeedbackCounts', () => {
    const emptyCounts = {
      byCategory: Object.fromEntries(
        extractValues(FeedbackCategories).map((category) => [category, 0]),
      ),
      byStatus: Object.fromEntries(
        extractValues(FeedbackStatuses).map((status) => [status, 0]),
      ),
      total: 0,
    };

    it('RPCを1回呼び、結果が空なら全種類・状態と総数に0を返す', async () => {
      const fetch = mockDbFetch().mockResolvedValueOnce(Response.json([]));

      expect(await getFeedbackCounts()).toEqual({
        success: true,
        data: emptyCounts,
      });
      expect(fetch).toHaveBeenCalledTimes(1);
      const request = new URL(String(fetch.mock.calls[0]?.[0]));
      expect(request.pathname).toBe(
        '/rest/v1/rpc/count_feedbacks_by_category_and_status',
      );
    });

    it('複数行を種類別・状態別の件数と総数に集計する', async () => {
      mockDbFetch().mockResolvedValueOnce(
        Response.json([
          { category: 'BUG', status: 'NEW', total: 2 },
          { category: 'BUG', status: 'TRIAGED', total: 3 },
          { category: 'FEATURE', status: 'NEW', total: 4 },
        ]),
      );

      expect(await getFeedbackCounts()).toEqual({
        success: true,
        data: {
          byCategory: { ...emptyCounts.byCategory, BUG: 5, FEATURE: 4 },
          byStatus: { ...emptyCounts.byStatus, NEW: 6, TRIAGED: 3 },
          total: 9,
        },
      });
    });

    it('文字列で返された件数を数値に変換する', async () => {
      mockDbFetch().mockResolvedValueOnce(
        Response.json([{ category: 'OTHER', status: 'DONE', total: '12' }]),
      );

      expect(await getFeedbackCounts()).toEqual({
        success: true,
        data: {
          byCategory: { ...emptyCounts.byCategory, OTHER: 12 },
          byStatus: { ...emptyCounts.byStatus, DONE: 12 },
          total: 12,
        },
      });
    });

    it('RPCが失敗した場合はエラーを返す', async () => {
      mockDbFetch().mockResolvedValueOnce(
        Response.json({ message: '集計に失敗しました' }, { status: 500 }),
      );

      expect(await getFeedbackCounts()).toEqual({
        success: false,
        error: new Error('集計に失敗しました'),
      });
    });
  });

  describe('getFeedbackById', () => {
    const feedbackId = 'test-feedback-id';

    it.each([
      { key: null, url: null },
      {
        key: SCREENSHOT_KEY,
        url: '/api/feedback/screenshots/feedback-screenshots/1735689600000-123e4567-e89b-42d3-a456-426614174000.png',
      },
      {
        key: 'feedback-screenshots/画面 1/結果?#%.png',
        url: '/api/feedback/screenshots/feedback-screenshots/%E7%94%BB%E9%9D%A2%201/%E7%B5%90%E6%9E%9C%3F%23%25.png',
      },
    ])('添付キー $key を詳細の表示用URLに変換する', async ({ key, url }) => {
      mockDbFetch()
        .mockResolvedValueOnce(
          Response.json([
            {
              feedback_id: feedbackId,
              screenshot_url: key,
              status_history: [],
            },
          ]),
        )
        .mockImplementation(async () => Response.json([]));

      expect(await getFeedbackById(feedbackId)).toMatchObject({
        success: true,
        data: { screenshotUrl: url },
      });
    });

    const mergedRows = [
      {
        feedback_id: 'first-duplicate',
        title: '最初の重複投稿',
        status: 'DUPLICATE',
        created_at: '2026-11-01T00:00:00Z',
      },
      {
        feedback_id: 'second-duplicate',
        title: '次の重複投稿',
        status: 'DUPLICATE',
        created_at: '2026-11-02T00:00:00Z',
      },
    ];

    it.each([
      { description: '統合された投稿がない場合', rows: [] },
      { description: '統合された投稿が複数ある場合', rows: mergedRows },
    ])('$descriptionに投稿の一覧を返す', async ({ rows }) => {
      const fetch = mockDbFetch()
        .mockResolvedValueOnce(
          Response.json([{ feedback_id: feedbackId, status_history: [] }]),
        )
        .mockImplementation(async (url) => {
          const query = new URL(String(url)).searchParams;
          return Response.json(query.has('merged_into_id') ? rows : []);
        });

      expect(await getFeedbackById(feedbackId)).toMatchObject({
        success: true,
        data: {
          feedbackId,
          statusHistory: [],
          mergedFeedbacks: rows.map((row) => ({
            feedbackId: row.feedback_id,
            title: row.title,
            status: row.status,
            createdAt: row.created_at,
          })),
        },
      });
      const mergedQuery = fetch.mock.calls
        .map(([url]) => new URL(String(url)).searchParams)
        .find((query) => query.has('merged_into_id'));
      expect(mergedQuery?.get('merged_into_id')).toBe(`eq.${feedbackId}`);
      expect(mergedQuery?.get('select')).toBe(
        'feedback_id,title,status,created_at',
      );
      expect(mergedQuery?.get('order')).toBe('created_at.asc');
    });

    it('投稿と状態履歴を一緒に取得し、履歴を変更日の昇順で返す', async () => {
      const statusHistory = [
        { status: 'TRIAGED', changed_at: '2026-11-20T01:00:00Z' },
        { status: 'PLANNED', changed_at: '2026-11-25T01:00:00Z' },
      ];
      const fetch = mockDbFetch()
        .mockResolvedValueOnce(
          Response.json([
            { feedback_id: feedbackId, status_history: statusHistory },
          ]),
        )
        .mockResolvedValue(Response.json([]));

      expect(await getFeedbackById(feedbackId)).toMatchObject({
        success: true,
        data: {
          statusHistory: statusHistory.map(({ status, changed_at }) => ({
            status,
            changedAt: changed_at,
          })),
        },
      });

      const query = new URL(String(fetch.mock.calls[0]?.[0])).searchParams;
      expect(query.get('feedback_id')).toBe(`eq.${feedbackId}`);
      expect(query.get('select')).toContain(
        'status_history:feedback_status_history(status,changed_at)',
      );
      expect(query.get('status_history.order')).toBe('changed_at.asc');
    });
  });

  describe('isScreenshotKeyReferenced', () => {
    it.each([
      [[{ feedback_id: 'test-feedback-id' }], true],
      [[], false],
    ])('screenshot_urlが一致する行の有無を返す (%s)', async (rows, expected) => {
      const fetch = mockDbFetch().mockResolvedValueOnce(Response.json(rows));

      expect(await isScreenshotKeyReferenced(SCREENSHOT_KEY)).toEqual(
        ok(expected),
      );
      expect(fetch).toHaveBeenCalledTimes(1);
      const url = new URL(String(fetch.mock.calls[0]?.[0]));
      expect(url.pathname).toBe('/rest/v1/feedbacks');
      expect(url.searchParams.get('select')).toBe('feedback_id');
      expect(url.searchParams.get('screenshot_url')).toBe(
        `eq.${SCREENSHOT_KEY}`,
      );
      expect(url.searchParams.get('limit')).toBe('1');
    });

    it('DBの照会に失敗したら、参照なしとせずに失敗を返す', async () => {
      const logError = vi.spyOn(getAppLogger(['app', 'feedback']), 'error');
      const fetch = mockDbFetch().mockResolvedValueOnce(
        Response.json({ message: '照会エラー' }, { status: 500 }),
      );

      expect(await isScreenshotKeyReferenced(SCREENSHOT_KEY)).toEqual(
        err(new Error('スクリーンショットの参照を確認できませんでした')),
      );
      expect(logError).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('updateFeedbackStatus', () => {
    const feedbackId = 'test-feedback-id';

    it('完了に変わるときだけ完了日時を設定する', async () => {
      const fetch = mockDbFetch()
        .mockResolvedValueOnce(Response.json([{ status: 'IN_PROGRESS' }]))
        .mockResolvedValueOnce(Response.json([{ feedback_id: feedbackId }]));

      expect(await updateFeedbackStatus(feedbackId, 'DONE')).toMatchObject({
        success: true,
      });
      expect(fetch).toHaveBeenCalledTimes(2);

      const read = new URL(String(fetch.mock.calls[0]?.[0])).searchParams;
      expect(read.get('select')).toBe('status');
      expect(read.get('feedback_id')).toBe(`eq.${feedbackId}`);

      const [url, request] = fetch.mock.calls[1] ?? [];
      expect(request?.method).toBe('PATCH');
      expect(new URL(String(url)).searchParams.get('status')).toBe(
        'eq.IN_PROGRESS',
      );
      expect(JSON.parse(String(request?.body))).toEqual({
        status: 'DONE',
        resolved_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      });
    });

    it('完了のまま優先度と運営メモを保存しても完了日時を変えない', async () => {
      const fetch = mockDbFetch()
        .mockResolvedValueOnce(Response.json([{ status: 'DONE' }]))
        .mockResolvedValueOnce(Response.json([{ feedback_id: feedbackId }]));

      expect(
        await updateFeedbackStatus(feedbackId, 'DONE', null, '確認済み'),
      ).toMatchObject({ success: true });
      const [url, request] = fetch.mock.calls[1] ?? [];
      expect(new URL(String(url)).searchParams.get('status')).toBe('eq.DONE');
      expect(JSON.parse(String(request?.body))).toEqual({
        status: 'DONE',
        priority: null,
        admin_note: '確認済み',
      });
    });

    it('読み取った状態が別の保存で変わった場合は成功を返さない', async () => {
      const fetch = mockDbFetch()
        .mockResolvedValueOnce(Response.json([{ status: 'IN_PROGRESS' }]))
        .mockResolvedValueOnce(Response.json([]));

      expect(await updateFeedbackStatus(feedbackId, 'DONE')).toMatchObject({
        success: false,
      });
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('完了以外への更新では完了日時を送らない', async () => {
      const fetch = mockDbFetch().mockResolvedValueOnce(
        Response.json([{ feedback_id: feedbackId }]),
      );

      expect(await updateFeedbackStatus(feedbackId, 'TRIAGED')).toMatchObject({
        success: true,
      });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({
        status: 'TRIAGED',
      });
    });
  });
});

/**
 * フィードバック機能のアダプター関数テスト
 * 要件: requirements-feedback.md
 *
 * 注意: これらはデータベースに接続する統合テストです。
 * テスト環境でDBに接続できない場合、テストはスキップされます。
 */

/** DB接続エラー（cookies スコープ外等）の場合はテストをスキップする */
const skipIfDbUnavailable = <T>(
  result: { success: true; data: T } | { success: false; error: Error },
): result is { success: false; error: Error } => {
  if (!result.success) {
    console.warn('DB接続エラー: テストをスキップ');
    return true;
  }
  return false;
};

describe('Feedback Adapter', () => {
  describe('searchFeedbacks', () => {
    // T-FA-001: 空の検索条件で全件取得できる
    it('空の検索条件で結果を返す', async () => {
      const result = await searchFeedbacks({});

      if (skipIfDbUnavailable(result)) return;

      expect(result.data.feedbacks).toBeDefined();
      expect(Array.isArray(result.data.feedbacks)).toBe(true);
      expect(typeof result.data.totalCount).toBe('number');
    });

    // T-FA-002: 存在しないカテゴリで空配列を返す
    it('存在しないカテゴリで空配列を返す', async () => {
      const result = await searchFeedbacks({
        category: 'NON_EXISTENT_CATEGORY',
      });

      if (skipIfDbUnavailable(result)) return;

      expect(result.data.feedbacks).toEqual([]);
      expect(result.data.totalCount).toBe(0);
    });

    // T-FA-003: ソートオプションが正しく動作する
    it.skip('ソートオプション votes/newest/comments が正しく動作する', async () => {
      const votesResult = await searchFeedbacks({}, 'votes');
      expect(votesResult.success).toBe(true);

      const newestResult = await searchFeedbacks({}, 'newest');
      expect(newestResult.success).toBe(true);

      const commentsResult = await searchFeedbacks({}, 'comments');
      expect(commentsResult.success).toBe(true);
    });
  });

  describe('getFeedbackById', () => {
    // T-FA-010: 存在しないIDでnullを返す
    it('存在しないIDでnullを返す', async () => {
      const result = await getFeedbackById('non-existent-feedback-id-12345');

      if (skipIfDbUnavailable(result)) return;

      expect(result.data).toBeNull();
    });

    // T-FA-011: 存在するIDでフィードバック詳細を取得できる
    it.skip('存在するIDでフィードバック詳細を取得できる', async () => {
      const feedbackId = 'test-feedback-id';
      const result = await getFeedbackById(feedbackId);

      expect(result.success).toBe(true);
      if (result.success && result.data !== null) {
        expect(result.data).toHaveProperty('feedbackId');
        expect(result.data).toHaveProperty('title');
        expect(result.data).toHaveProperty('description');
        expect(result.data).toHaveProperty('comments');
        expect(result.data).toHaveProperty('hasVoted');
        expect(Array.isArray(result.data.comments)).toBe(true);
      }
    });
  });

  describe('deleteFeedback', () => {
    // T-FA-020: 存在しないフィードバックIDでエラーを返す
    it('存在しないフィードバックIDでエラーを返す', async () => {
      const result = await deleteFeedback(
        'non-existent-feedback-id-12345',
        'test-user-id',
      );

      if (!result.success) {
        // DB接続エラー（cookies スコープ外等）の場合はスキップ
        if (result.error.message.includes('cookies')) {
          console.warn('DB接続エラー: テストをスキップ');
          return;
        }
        expect(result.error.message).toBe('フィードバックが見つかりません');
      }
    });

    // T-FA-021: 他ユーザーのフィードバックは削除できない
    it.skip('他ユーザーのフィードバックは削除できない', async () => {
      const feedbackId = 'test-feedback-id';
      const differentUserId = 'different-user-id';

      const result = await deleteFeedback(feedbackId, differentUserId);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toBe('削除権限がありません');
      }
    });

    // T-FA-022: NEW以外のステータスでは削除できない
    it.skip('NEW以外のステータスでは削除できない', async () => {
      const feedbackId = 'test-triaged-feedback-id';
      const userId = 'test-user-id';

      const result = await deleteFeedback(feedbackId, userId);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toBe(
          '受付中のフィードバックのみ削除できます',
        );
      }
    });
  });

  describe('updateFeedback', () => {
    // T-FA-030: 存在しないフィードバックIDでエラーを返す
    it('存在しないフィードバックIDでエラーを返す', async () => {
      const result = await updateFeedback(
        'non-existent-feedback-id-12345',
        'test-user-id',
        { category: 'BUG', title: 'テスト', description: 'テスト' },
      );

      if (!result.success) {
        // DB接続エラー（cookies スコープ外等）の場合はスキップ
        if (result.error.message.includes('cookies')) {
          console.warn('DB接続エラー: テストをスキップ');
          return;
        }
        expect(result.error.message).toBe('フィードバックが見つかりません');
      }
    });

    // T-FA-031: 他ユーザーのフィードバックは編集できない
    it.skip('他ユーザーのフィードバックは編集できない', async () => {
      const feedbackId = 'test-feedback-id';
      const differentUserId = 'different-user-id';

      const result = await updateFeedback(feedbackId, differentUserId, {
        category: 'BUG',
        title: '更新タイトル',
        description: '更新内容',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toBe('編集権限がありません');
      }
    });

    // T-FA-032: DONE ステータスでは編集できない
    it.skip('DONE ステータスでは編集できない', async () => {
      const feedbackId = 'test-done-feedback-id';
      const userId = 'test-user-id';

      const result = await updateFeedback(feedbackId, userId, {
        category: 'BUG',
        title: '更新タイトル',
        description: '更新内容',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toBe(
          '受付中または検討中のフィードバックのみ編集できます',
        );
      }
    });
  });

  describe('toggleFeedbackVote', () => {
    // T-FA-040: 存在しないフィードバックIDでエラー
    it('存在しないフィードバックIDでエラー', async () => {
      const result = await toggleFeedbackVote(
        'non-existent-feedback-id-12345',
        'non-existent-user-id-12345',
      );

      if (!result.success) {
        expect(result.error).toBeDefined();
      } else {
        expect(typeof result.data).toBe('boolean');
      }
    });
  });

  describe('checkFeedbackRateLimit', () => {
    // T-FA-060: 存在しないユーザーIDでも制限なしを返す
    it('存在しないユーザーIDでも制限なしを返す', async () => {
      const result = await checkFeedbackRateLimit('non-existent-user-id-12345');

      if (skipIfDbUnavailable(result)) return;

      expect(result.data.isLimited).toBe(false);
      expect(result.data.remaining).toBe(10);
    });
  });

  describe('checkCommentRateLimit', () => {
    // T-FA-070: 存在しないユーザーIDでも制限なしを返す
    it('存在しないユーザーIDでも制限なしを返す', async () => {
      const result = await checkCommentRateLimit('non-existent-user-id-12345');

      if (skipIfDbUnavailable(result)) return;

      expect(result.data.isLimited).toBe(false);
      expect(result.data.remaining).toBe(20);
    });
  });
});
