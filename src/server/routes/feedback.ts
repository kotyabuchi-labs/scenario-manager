import { Hono } from 'hono';
import { z } from 'zod';

import { input } from '../input';
import { sendResult } from '../sendResult';

import {
  checkRateLimitAction,
  createFeedbackAction,
  updateFeedbackAction,
} from '@/components/blocks/FeedbackModal/actions';
import {
  feedbackPostFormSchema,
  feedbackTextSchema,
} from '@/components/blocks/FeedbackModal/schema';
import { ulidSchema } from '@/lib/ulidSchema';

export const feedbackRoutes = new Hono()
  .get('/limit', async (c) => sendResult(c, await checkRateLimitAction()))
  .post('/', input('form', feedbackPostFormSchema), async (c) => {
    const { feedbackId, element, elementImage, ...post } = c.req.valid('form');
    return sendResult(
      c,
      await createFeedbackAction(
        {
          ...post,
          element: element && { ...element, image: elementImage ?? null },
        },
        feedbackId,
      ),
    );
  })
  .put(
    '/:feedbackId',
    input('param', z.object({ feedbackId: ulidSchema })),
    input(
      'json',
      z.object({ input: feedbackTextSchema, isResend: z.boolean() }),
    ),
    async (c) => {
      const { input: values, isResend } = c.req.valid('json');
      return sendResult(
        c,
        await updateFeedbackAction(
          c.req.valid('param').feedbackId,
          values,
          isResend,
        ),
      );
    },
  );
