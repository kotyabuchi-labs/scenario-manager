import { NextResponse } from 'next/server';

import { loadFailureResponse } from '../../loadFailureResponse';

import { getHistoryOverview } from '@/app/(main)/sessions/adapter';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';
import { getTokyoDate } from '@/lib/sessionSchedule';

/** ログイン中のユーザーの履歴集計を返す。 */
export async function GET() {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return currentUserFailureResponse(viewer.error);

  const result = await getHistoryOverview(viewer.data, getTokyoDate());
  if (!result.success)
    return loadFailureResponse('過去のセッションの集計', result.error);
  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
