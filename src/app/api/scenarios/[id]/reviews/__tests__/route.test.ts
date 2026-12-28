import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../route';

import { getScenarioReviews } from '@/app/(main)/scenarios/[id]/adapter';
import { err, ok } from '@/types/result';

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  getAppLogger: () => ({ error: logError }),
}));
vi.mock('@/app/(main)/scenarios/[id]/adapter');

const SCENARIO_ID = '01KFVSER000000000000000001';
const REVIEW_ID = '01KFVSER000000000000000002';
const CREATED_AT = '2026-06-01T00:02:00.123456';
const page = { reviews: [], totalCount: 0, hasMore: false };

const load = (query = '', id = SCENARIO_ID) =>
  GET(new NextRequest(`http://localhost/api/scenarios/${id}/reviews${query}`), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getScenarioReviews).mockResolvedValue(ok(page));
});

describe('シナリオのレビューの API', () => {
  it('並び順と、最後に表示したレビューの並びの値を渡し、結果を使い回させない', async () => {
    const response = await load();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await response.json()).toEqual(page);
    expect(getScenarioReviews).toHaveBeenLastCalledWith(
      SCENARIO_ID,
      'newest',
      null,
    );

    const after = `afterId=${REVIEW_ID}&afterCreatedAt=${CREATED_AT}`;
    await load(`?sort=rating_high&${after}&afterRating=4`);
    expect(getScenarioReviews).toHaveBeenLastCalledWith(
      SCENARIO_ID,
      'rating_high',
      { userReviewId: REVIEW_ID, createdAt: CREATED_AT, rating: 4 },
    );

    await load(`?sort=rating_low&${after}`);
    expect(getScenarioReviews).toHaveBeenLastCalledWith(
      SCENARIO_ID,
      'rating_low',
      { userReviewId: REVIEW_ID, createdAt: CREATED_AT, rating: null },
    );
  });

  it('レビューの日時に時差が付いていても、その値のまま続きを読む', async () => {
    const createdAt = `${CREATED_AT}+00:00`;
    const response = await load(
      `?afterId=${REVIEW_ID}&afterCreatedAt=${encodeURIComponent(createdAt)}`,
    );

    expect(response.status).toBe(200);
    expect(getScenarioReviews).toHaveBeenLastCalledWith(SCENARIO_ID, 'newest', {
      userReviewId: REVIEW_ID,
      createdAt,
      rating: null,
    });
  });

  it(
    '並び順や位置の値が正しくなければ、読み取らずに 400 を返す',
    { meta: { commonEvidence: ['scenario-reviews-invalid-input'] } },
    async () => {
      for (const query of [
        '?sort=oldest',
        `?afterId=${REVIEW_ID}`,
        `?afterCreatedAt=${CREATED_AT}`,
        '?afterRating=3',
        `?afterId=x&afterCreatedAt=${CREATED_AT}`,
        `?afterId=${REVIEW_ID}&afterCreatedAt=${CREATED_AT}",rating.gt.0`,
        `?afterId=${REVIEW_ID}&afterCreatedAt=${CREATED_AT}&afterRating=6`,
      ]) {
        expect((await load(query)).status, query).toBe(400);
      }
      expect((await load('', 'unknown')).status).toBe(400);
      expect(getScenarioReviews).not.toHaveBeenCalled();
    },
  );

  it(
    'データベースの失敗で返せないとき、決まった文言だけを 503 で返し、原因はログに残す',
    { meta: { commonEvidence: ['scenario-reviews-load-failure'] } },
    async () => {
      const cause = new Error('relation user_reviews does not exist');
      vi.mocked(getScenarioReviews).mockResolvedValue(err(cause));

      const response = await load();

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: 'レビューを取得できませんでした',
      });
      expect(logError.mock.calls.flat()).toContain(cause);
      expect(logError.mock.calls.flat()).toContain(SCENARIO_ID);
    },
  );
});
