import { type NextRequest, NextResponse } from 'next/server';
import { isNil } from 'ramda';

import { calendarQuerySchema } from '../schema';

import {
  getCalendarAvailability,
  getCurrentUserId,
} from '@/app/(main)/sessions/adapter';
import { getAppLogger } from '@/lib/logger';

const logger = getAppLogger(['app', 'sessions']);

/** 閲覧者がカレンダーの範囲に出したスケジュールを返す。 */
export async function GET(request: NextRequest) {
  const parsed = calendarQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: '表示月が正しくありません' },
      { status: 400 },
    );
  const userId = await getCurrentUserId();
  if (isNil(userId))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const result = await getCalendarAvailability(
    userId,
    parsed.data.year,
    parsed.data.month,
  );
  if (!result.success) {
    logger.error`カレンダー用のスケジュールを返せませんでした: ${result.error}`;
    return NextResponse.json({ error: result.error.message }, { status: 500 });
  }
  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
