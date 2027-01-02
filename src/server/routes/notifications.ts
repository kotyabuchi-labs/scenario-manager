import { Hono } from 'hono';
import { z } from 'zod';

import { input } from '../input';
import { sendResult } from '../sendResult';

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '@/app/(main)/notifications/actions';
import {
  notificationCategorySchema,
  notificationIdSchema,
} from '@/app/(main)/notifications/schema';

export const notificationRoutes = new Hono()
  .put(
    '/read',
    input('json', z.object({ category: notificationCategorySchema })),
    async (c) =>
      sendResult(c, await markAllNotificationsReadAction(c.req.valid('json'))),
  )
  .put(
    '/:notificationId/read',
    input('param', z.object({ notificationId: notificationIdSchema })),
    async (c) =>
      sendResult(
        c,
        await markNotificationReadAction(c.req.valid('param').notificationId),
      ),
  );
