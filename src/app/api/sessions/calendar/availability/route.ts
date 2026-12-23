import { type NextRequest, NextResponse } from 'next/server';

import { loadFailureResponse } from '../../loadFailureResponse';
import { calendarQuerySchema } from '../schema';

import { getCalendarAvailability } from '@/app/(main)/sessions/adapter';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';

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
  const viewer = await getCurrentUserId();
  if (!viewer.success) return currentUserFailureResponse(viewer.error);
  const result = await getCalendarAvailability(
    viewer.data,
    parsed.data.year,
    parsed.data.month,
  );
  if (!result.success)
    return loadFailureResponse('カレンダーのスケジュール', result.error);
  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
