import { z } from 'zod';

/** 1件を既読にするときの通知の ID（DB の uuid）。 */
export const notificationIdSchema = z.uuid();

/** まとめて既読にするときの種類。all はすべての種類。 */
export const notificationCategorySchema = z.enum([
  'all',
  'session',
  'feedback',
]);

export type NotificationCategory = z.infer<typeof notificationCategorySchema>;
