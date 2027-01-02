import { Hono } from 'hono';
import { z } from 'zod';

import { input } from '../input';
import { sendResult } from '../sendResult';

import {
  createVideoAction,
  deleteVideoAction,
} from '@/app/(main)/scenarios/[id]/actions';
import { videoFormSchema } from '@/app/(main)/scenarios/[id]/schema';
import { ulidSchema } from '@/lib/ulidSchema';

/** 自分が登録したプレイ動画 */
export const videoRoutes = new Hono()
  .post(
    '/',
    input(
      'json',
      z.object({
        target: z.object({ scenarioId: ulidSchema, videoLinkId: ulidSchema }),
        input: videoFormSchema,
      }),
    ),
    async (c) => {
      const { target, input: values } = c.req.valid('json');
      return sendResult(c, await createVideoAction(target, values));
    },
  )
  .delete(
    '/:videoLinkId',
    input('param', z.object({ videoLinkId: ulidSchema })),
    input('json', z.object({ isResend: z.boolean() })),
    async (c) =>
      sendResult(
        c,
        await deleteVideoAction(
          c.req.valid('param'),
          c.req.valid('json').isResend,
        ),
      ),
  );
