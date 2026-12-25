import { type NextRequest, NextResponse } from 'next/server';

import { reviewListRequestSchema } from './schema';

import { getScenarioReviews } from '@/app/(main)/scenarios/[id]/adapter';
import { getAppLogger } from '@/lib/logger';

import type { ReviewPage } from '@/app/(main)/scenarios/[id]/interface';

const logger = getAppLogger(['app', 'scenarios']);

/** シナリオのレビューを、選んだ並び順で1ページ分返す。未ログインでも読める。 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const parsed = reviewListRequestSchema.safeParse({
    ...Object.fromEntries(request.nextUrl.searchParams),
    scenarioId: (await params).id,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: '読み込みの条件が正しくありません' },
      { status: 400 },
    );
  }

  const { scenarioId, sort, cursor } = parsed.data;
  const result = await getScenarioReviews(scenarioId, sort, cursor);
  if (!result.success) {
    logger.error`レビューを取得できませんでした（scenarioId: ${scenarioId}）: ${result.error}`;
    return NextResponse.json(
      { error: 'レビューを取得できませんでした' },
      { status: 503 },
    );
  }
  return NextResponse.json<ReviewPage>(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
