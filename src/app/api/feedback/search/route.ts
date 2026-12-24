import { type NextRequest, NextResponse } from 'next/server';
import { isNil } from 'ramda';

import { searchFeedbacks } from '@/app/(main)/feedback/adapter';
import { extractValues, FeedbackCategories, FeedbackStatuses } from '@/db/enum';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';

import type {
  FeedbackSearchParams,
  FeedbackSearchResponse,
} from '@/app/(main)/feedback/interface';

const logger = getAppLogger(['app', 'feedback']);

const VALID_STATUSES: readonly string[] = extractValues(FeedbackStatuses);
const VALID_CATEGORIES: readonly string[] = extractValues(FeedbackCategories);

export const dynamic = 'force-dynamic';

const VALID_SORT_OPTIONS = ['votes', 'newest', 'comments'] as const;
type ValidSortOption = (typeof VALID_SORT_OPTIONS)[number];

const MAX_LIMIT = 100;

/** 一覧を検索する。利用者を確認できなければ、理由に応じて 401・403・503 を返す。 */
export async function GET(request: NextRequest) {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return currentUserFailureResponse(viewer.error);
  const userId = viewer.data;

  const { searchParams } = request.nextUrl;

  const params: FeedbackSearchParams = {};

  const category = searchParams.get('category');
  if (
    !isNil(category) &&
    category !== '' &&
    VALID_CATEGORIES.includes(category)
  ) {
    params.category = category;
  }

  const statuses = searchParams.get('statuses');
  if (!isNil(statuses) && statuses !== '') {
    params.statuses = statuses
      .split(',')
      .filter((s) => VALID_STATUSES.includes(s));
  }

  const q = searchParams.get('q');
  if (!isNil(q) && q !== '') {
    params.q = q;
  }

  const mine = searchParams.get('mine');
  if (mine === 'true') {
    params.mine = true;
    params.userId = userId;
  }

  // ソートオプションのバリデーション
  const sortParam = searchParams.get('sort');
  const sort: ValidSortOption =
    sortParam && VALID_SORT_OPTIONS.includes(sortParam as ValidSortOption)
      ? (sortParam as ValidSortOption)
      : 'votes';

  // limit/offset の上限チェック
  const rawLimit = Number.parseInt(searchParams.get('limit') ?? '20', 10);
  const rawOffset = Number.parseInt(searchParams.get('offset') ?? '0', 10);
  const limit = Math.min(
    Math.max(Number.isNaN(rawLimit) ? 20 : rawLimit, 1),
    MAX_LIMIT,
  );
  const offset = Math.max(Number.isNaN(rawOffset) ? 0 : rawOffset, 0);

  if (statuses === '') {
    return NextResponse.json<FeedbackSearchResponse>({
      feedbacks: [],
      totalCount: 0,
      userId,
    });
  }

  const result = await searchFeedbacks(params, sort, limit, offset, userId);

  if (!result.success) {
    logger.error`フィードバックの一覧を取得できませんでした: ${result.error}`;
    return NextResponse.json(
      { error: 'フィードバックの一覧を取得できませんでした' },
      { status: 503 },
    );
  }

  return NextResponse.json<FeedbackSearchResponse>({
    ...result.data,
    userId,
  });
}
