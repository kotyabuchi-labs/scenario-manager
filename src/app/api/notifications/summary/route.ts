import { NextResponse } from 'next/server';

import {
  countUnread,
  listNotifications,
} from '@/app/(main)/notifications/adapter';
import {
  currentUserFailureResponse,
  getCurrentUserId,
} from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';

import type { NotificationSummary } from '@/app/(main)/notifications/interface';

const logger = getAppLogger(['app', 'notifications']);

// ベルのパネルに並べる件数
const LATEST_COUNT = 5;

/** ベル用の要約（未読の件数と新しい5件）。利用者を確認できなければ、理由に応じて 401・403・503。 */
export async function GET() {
  const viewer = await getCurrentUserId();
  if (!viewer.success) return currentUserFailureResponse(viewer.error);
  const [unread, latest] = await Promise.all([
    countUnread(viewer.data),
    listNotifications(viewer.data, LATEST_COUNT),
  ]);
  if (!unread.success || !latest.success) {
    const errors = [unread, latest].flatMap((result) =>
      result.success ? [] : [result.error],
    );
    logger.error`通知の要約を取得できませんでした: ${errors}`;
    return NextResponse.json(
      { error: '通知を取得できませんでした' },
      { status: 503 },
    );
  }
  const summary: NotificationSummary = {
    unreadCount: unread.data,
    latest: latest.data,
  };
  return NextResponse.json(summary, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
