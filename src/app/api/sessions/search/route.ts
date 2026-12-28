import { type NextRequest, NextResponse } from 'next/server';
import { isNil } from 'ramda';

import { publicSessionSearchSchema } from './schema';

import { searchPublicSessions } from '@/app/(main)/sessions/adapter';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';
import { parseCalendarDate } from '@/lib/dateTime';
import { ok } from '@/types/result';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const parsed = publicSessionSearchSchema.safeParse({
    systems: searchParams.get('systems') ?? undefined,
    phases: searchParams.get('phases') ?? undefined,
    dateFrom: searchParams.get('dateFrom') ?? undefined,
    dateTo: searchParams.get('dateTo') ?? undefined,
    q: searchParams.get('q') ?? undefined,
    following: searchParams.get('following') ?? undefined,
    sort: searchParams.get('sort') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
    offset: searchParams.get('offset') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: '検索条件が正しくありません' },
      { status: 400 },
    );
  }

  const {
    systems,
    phases,
    dateFrom,
    dateTo,
    q,
    following,
    sort,
    limit,
    offset,
  } = parsed.data;
  // 誰が見ても同じ検索では利用者を確かめず、確認の失敗で一覧を止めない
  const viewer = following ? await getCurrentUserId() : ok(null);
  if (!viewer.success) return currentUserFailureResponse(viewer.error);
  const result = await searchPublicSessions(
    {
      ...(systems && systems.length > 0 ? { systemIds: systems } : {}),
      phases,
      ...(dateFrom ? { dateFrom: parseCalendarDate(dateFrom) } : {}),
      ...(dateTo ? { dateTo: parseCalendarDate(dateTo) } : {}),
      ...(q ? { scenarioName: q } : {}),
      ...(isNil(viewer.data) ? {} : { followerId: viewer.data }),
    },
    sort,
    limit,
    offset,
  );

  if (!result.success) {
    return NextResponse.json({ error: result.error.message }, { status: 500 });
  }

  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
