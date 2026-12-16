import { z } from 'zod';

import { NOTIFICATION_CATEGORY_FILTERS } from './searchParams';

/** 1件を既読にするときの通知の ID（DB の uuid）。 */
export const notificationIdSchema = z.uuid();

/** まとめて既読にするときの種類。all はすべての種類。 */
export const notificationCategorySchema = z.enum(NOTIFICATION_CATEGORY_FILTERS);
