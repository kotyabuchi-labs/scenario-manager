import type { NotificationCategory } from '../searchParams';

/** 通知の種類の表示名。左の列とスマホのチェックボックスで同じ名前を使う。 */
export const NOTIFICATION_CATEGORY_NAMES = {
  all: 'すべて',
  session: 'セッション',
  feedback: 'フィードバック',
} as const satisfies Record<NotificationCategory, string>;
