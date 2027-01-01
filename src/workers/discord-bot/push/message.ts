import { isNil } from 'ramda';
import { z } from 'zod';

import {
  buildNotificationText,
  type NotificationTextSource,
} from '@/lib/notificationText';

/** ブラウザに渡す中身。受け取った側（public/sw.js）が、そのまま OS の通知にする */
export const pushMessageSchema = z.object({
  title: z.string(),
  body: z.string(),
  /** 押したときに開く先（サイトの中のパス） */
  path: z.string(),
});
type PushMessage = z.infer<typeof pushMessageSchema>;

/**
 * 本文の長さの上限。1文字は JSON で多くて6バイトなので、
 * 題と開く先を足しても、配信サービスが受け取る上限（3993バイト）に収まる。OS の通知に出るのは、これよりずっと短い
 */
const MAX_BODY_CHARACTERS = 600;

/** 本文にする。detail があれば2行目に置く */
export const toPushBody = (line: string, detail: string | null = null) => {
  const text = isNil(detail) ? line : `${line}\n${detail}`;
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
    body: toPushBody(title, detail),
    path: `/notifications/${notification.notification_id}/open`,
  };
};

export type { PushMessage };
