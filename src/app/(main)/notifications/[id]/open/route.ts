import { isNil } from 'ramda';

import { findNotification, markNotificationRead } from '../../adapter';
import { buildNotificationView } from '../../buildNotificationView';
import { notificationIdSchema } from '../../schema';

import { getCurrentUserId } from '@/lib/currentUser';
import { getAppLogger } from '@/lib/logger';

import type { Route } from 'next';

const logger = getAppLogger(['app', 'notifications']);

/** 通知を既読にして、移る先を返す。本人あての通知を読めなければ通知の画面 */
const openNotification = async (id: string): Promise<Route> => {
  const parsed = notificationIdSchema.safeParse(id);
  if (!parsed.success) return '/notifications';
  const viewer = await getCurrentUserId();
  if (!viewer.success) return '/notifications';

  const found = await findNotification(viewer.data, parsed.data);
  if (!found.success) {
    logger.error`OS の通知から開く通知を読めませんでした: ${found.error}`;
    return '/notifications';
  }
  if (isNil(found.data)) return '/notifications';

  const read = await markNotificationRead(viewer.data, parsed.data);
  // 未読のまま残るだけなので、移る先は開く
  if (!read.success)
    logger.error`OS の通知から開いた通知を既読にできませんでした: ${read.error}`;
  return buildNotificationView(found.data)?.href ?? '/notifications';
};

/**
 * OS の通知を押したときに開く URL（settings.push.open）。通知の画面の行を押したときと同じ先へ移す。
 * 開くだけで既読になるので、<Link> から使わない（先読みで既読になる）。
 */
export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const { id } = await params;
  return new Response(null, {
    status: 303,
    headers: {
      Location: await openNotification(id),
      'Cache-Control': 'private, no-store',
    },
  });
};
