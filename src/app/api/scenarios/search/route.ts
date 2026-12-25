import { type NextRequest, NextResponse } from 'next/server';
import { isNil } from 'ramda';

import { scenarioSearchPageSchema } from './schema';

import {
  getScenarioCategoryCounts,
  searchScenarios,
  UNKNOWN_CATEGORY_COUNTS,
  withScenarioFavorites,
  withUnknownFavorites,
} from '@/app/(main)/scenarios/adapter';
import {
  loadSearchParams,
  toSearchParams,
} from '@/app/(main)/scenarios/searchParams';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';
import { ok } from '@/types/result';

import type { SearchResult } from '@/app/(main)/scenarios/interface';

const logger = getAppLogger(['app', 'scenarios']);

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const page = scenarioSearchPageSchema.safeParse({
    limit: searchParams.get('limit') ?? undefined,
    offset: searchParams.get('offset') ?? undefined,
  });
  if (!page.success) {
    return NextResponse.json(
      { error: '検索条件が正しくありません' },
      { status: 400 },
    );
  }
  const { limit, offset } = page.data;

  const parsed = loadSearchParams(searchParams);
  const params = toSearchParams(parsed);

  const viewer = await getCurrentUserId();
  const userId = viewer.success ? viewer.data : null;
  const isViewerUnavailable =
    !viewer.success && viewer.error.reason === 'unavailable';
  // 個人の分類は利用者が分からないと絞り込めない。0件の結果に見せず、失敗として返す。
  if (isViewerUnavailable && (!isNil(parsed.is) || parsed.notIs.length > 0)) {
    return currentUserFailureResponse(viewer.error);
  }

  const result = await searchScenarios(params, parsed.sort, limit, offset);

  if (!result.success) {
    logger.error`シナリオの検索に失敗しました: ${result.error}`;
    return NextResponse.json(
      { error: 'シナリオの検索に失敗しました' },
      { status: 500 },
    );
  }

  // 補助情報の取得に失敗しても検索結果は返す。
  const [categoryCountsResult, scenarios] = await Promise.all([
    isViewerUnavailable
      ? ok(UNKNOWN_CATEGORY_COUNTS)
      : getScenarioCategoryCounts(userId),
    isViewerUnavailable
      ? withUnknownFavorites(result.data.scenarios)
      : withScenarioFavorites(result.data.scenarios, userId),
  ]);
  if (!categoryCountsResult.success) {
    logger.error`Category counts fetch error: ${categoryCountsResult.error}`;
  }
  return NextResponse.json<SearchResult>({
    ...result.data,
    scenarios,
    categoryCounts: categoryCountsResult.success
      ? categoryCountsResult.data
      : UNKNOWN_CATEGORY_COUNTS,
  });
}
