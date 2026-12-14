import { type NextRequest, NextResponse } from 'next/server';

import { calendarQuerySchema } from './schema';

import {
  getCalendarSessions,
  getCurrentUserId,
} from '@/app/(main)/sessions/adapter';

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
  if (!userId)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const result = await getCalendarSessions(
    userId,
    parsed.data.year,
    parsed.data.month,
  );
  if (!result.success)
    return NextResponse.json({ error: result.error.message }, { status: 500 });
  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
