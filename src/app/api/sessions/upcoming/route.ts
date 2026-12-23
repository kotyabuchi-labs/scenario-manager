import { NextResponse } from 'next/server';

import { loadFailureResponse } from '../loadFailureResponse';
import { upcomingQuerySchema } from '../schema';

import {
  getNextUpcomingSession,
  getUpcomingSessions,
} from '@/app/(main)/sessions/adapter';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';
import { getTokyoDate } from '@/lib/sessionSchedule';

import type { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const parsed = upcomingQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: '検索条件が正しくありません' },
      { status: 400 },
    );
  const viewer = await getCurrentUserId();
  if (!viewer.success) return currentUserFailureResponse(viewer.error);
  const { mode, sort, limit, offset, group } = parsed.data;
  const result =
    mode === 'next'
      ? await getNextUpcomingSession(viewer.data, getTokyoDate())
      : await getUpcomingSessions(viewer.data, sort, limit, offset, group);
  if (!result.success)
    return loadFailureResponse('参加予定のセッション', result.error);
  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
