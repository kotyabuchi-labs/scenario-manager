import { NextResponse } from 'next/server';
import { isNil } from 'ramda';

import {
  getCurrentUserId,
  getHistoryOverview,
} from '@/app/(main)/sessions/adapter';
import { getTokyoDate } from '@/lib/sessionSchedule';

/** ログイン中のユーザーの履歴集計を返す。 */
export async function GET() {
  const userId = await getCurrentUserId();
  if (isNil(userId))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const result = await getHistoryOverview(userId, getTokyoDate());
  if (!result.success)
    return NextResponse.json({ error: result.error.message }, { status: 500 });
  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
