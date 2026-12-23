import { NextResponse } from 'next/server';

import { loadFailureResponse } from '../loadFailureResponse';
import { historyQuerySchema } from '../schema';

import { getHistorySessions } from '@/app/(main)/sessions/adapter';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';

import type { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const parsed = historyQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: '検索条件が正しくありません' },
      { status: 400 },
    );
  const viewer = await getCurrentUserId();
  if (!viewer.success) return currentUserFailureResponse(viewer.error);
  const { sort, roles, statuses, systems, limit, offset } = parsed.data;
  const result = await getHistorySessions(
    viewer.data,
    roles,
    statuses,
    systems,
    sort,
    limit,
    offset,
  );
  if (!result.success)
    return loadFailureResponse('過去のセッション', result.error);
  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
