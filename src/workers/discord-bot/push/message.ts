import { isNil } from 'ramda';

import {
  buildNotificationText,
  type NotificationTextSource,
} from '@/lib/notificationText';

/** ブラウザに渡す中身。受け取った側（public/sw.js）が、そのまま OS の通知にする */
type PushMessage = {
  title: string;
  body: string;
  /** 押したときに開く先（サイトの中のパス） */
  path: string;
};

/**
 * 本文の長さの上限。1文字は JSON で多くて6バイトなので、
 * 題と開く先を足しても、配信サービスが受け取る上限（3993バイト）に収まる。OS の通知に出るのは、これよりずっと短い
 */
const MAX_BODY_CHARACTERS = 600;

const truncate = (text: string): string => {
  const characters = Array.from(text);
  return characters.length <= MAX_BODY_CHARACTERS
    ? text
    : `${characters.slice(0, MAX_BODY_CHARACTERS - 1).join('')}…`;
};

/** ヘッダーの通知1件を、OS の通知にする。対象が消えていれば null */
export const buildNotificationMessage = (
  notification: NotificationTextSource & {
    notification_id: string;
    session: { session_name: string } | null;
  },
): PushMessage | null => {
  const text = buildNotificationText(
    notification,
    notification.session?.session_name ?? null,
  );
  if (isNil(text)) return null;
  const { kind, title, detail } = text;
  return {
    title: kind,
    body: truncate(isNil(detail) ? title : `${title}\n${detail}`),
    path: `/notifications/${notification.notification_id}/open`,
  };
};

export type { PushMessage };
