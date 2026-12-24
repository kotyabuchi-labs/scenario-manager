import { type NextRequest, NextResponse } from 'next/server';
import { isNil } from 'ramda';

import {
  getScenarioCategoryCounts,
  searchScenarios,
  UNKNOWN_CATEGORY_COUNTS,
  withScenarioFavorites,
} from '@/app/(main)/scenarios/adapter';
import {
  loadSearchParams,
  toSearchParams,
} from '@/app/(main)/scenarios/searchParams';
import { getCurrentUser } from '@/db/currentUser';
import { getAppLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

import type { SearchResult } from '@/app/(main)/scenarios/interface';

const logger = getAppLogger(['app', 'scenarios']);

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  const parsed = loadSearchParams(searchParams);
  const params = toSearchParams(parsed);

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  let userId: string | null = null;
  if (!isNil(authUser)) {
    const userResult = await getCurrentUser();
    if (userResult.success && !isNil(userResult.data)) {
      userId = userResult.data.userId;
    }
  }

  const limit = Number.parseInt(searchParams.get('limit') ?? '20', 10);
  const offset = Number.parseInt(searchParams.get('offset') ?? '0', 10);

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
    getScenarioCategoryCounts(userId),
    withScenarioFavorites(result.data.scenarios, userId),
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
