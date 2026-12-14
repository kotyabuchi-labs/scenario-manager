import { NextResponse } from 'next/server';

import { historyQuerySchema } from '../schema';

import {
  getCurrentUserId,
  getHistorySessions,
} from '@/app/(main)/sessions/adapter';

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
  const userId = await getCurrentUserId();
  if (!userId)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { sort, roles, statuses, systems, limit, offset } = parsed.data;
  const result = await getHistorySessions(
    userId,
    roles,
    statuses,
    systems,
    sort,
    limit,
    offset,
  );
  if (!result.success)
    return NextResponse.json({ error: result.error.message }, { status: 500 });
  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
