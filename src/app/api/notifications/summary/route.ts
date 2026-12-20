import { NextResponse } from 'next/server';
import { isNil } from 'ramda';

import {
  countUnread,
  listNotifications,
} from '@/app/(main)/notifications/adapter';
import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';

import type { NotificationSummary } from '@/app/(main)/notifications/interface';

const logger = getAppLogger(['app', 'notifications']);

// ベルのパネルに並べる件数
const LATEST_COUNT = 5;

/** ベル用の要約（未読の件数と新しい5件）。未ログインは 401。 */
export async function GET() {
  const userId = await getCurrentUserId();
  if (isNil(userId))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [unread, latest] = await Promise.all([
    countUnread(userId),
    listNotifications(userId, LATEST_COUNT),
  ]);
  if (!unread.success || !latest.success) {
    const errors = [unread, latest].flatMap((result) =>
      result.success ? [] : [result.error],
    );
    logger.error`通知の要約を取得できませんでした: ${errors}`;
    return NextResponse.json(
      { error: '通知を取得できませんでした' },
      { status: 500 },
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
