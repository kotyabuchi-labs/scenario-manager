import { Hono } from 'hono';
import { z } from 'zod';

import { input } from '../input';
import { sendResult } from '../sendResult';

import {
  createReviewAction,
  deleteReviewAction,
  updateReviewAction,
} from '@/app/(main)/scenarios/[id]/actions';
import { reviewFormSchema } from '@/app/(main)/scenarios/[id]/schema';
import { ulidSchema } from '@/lib/ulidSchema';

const reviewTarget = input('param', z.object({ userReviewId: ulidSchema }));

/** 自分が書いたシナリオのレビュー */
export const reviewRoutes = new Hono()
  .post(
    '/',
    input(
      'json',
      z.object({
        target: z.object({
          scenarioId: ulidSchema,
          userReviewId: ulidSchema,
          sessionId: ulidSchema.optional(),
        }),
        input: reviewFormSchema,
        isPlayedMarked: z.boolean(),
      }),
    ),
    async (c) => {
      const { target, input: values, isPlayedMarked } = c.req.valid('json');
      return sendResult(
        c,
        await createReviewAction(target, values, isPlayedMarked),
      );
    },
  )
  .put(
    '/:userReviewId',
    reviewTarget,
    input('json', reviewFormSchema),
    async (c) =>
      sendResult(
        c,
        await updateReviewAction(c.req.valid('param'), c.req.valid('json')),
      ),
  )
  .delete(
    '/:userReviewId',
    reviewTarget,
    input('json', z.object({ isResend: z.boolean() })),
    async (c) =>
      sendResult(
        c,
        await deleteReviewAction(
          c.req.valid('param'),
          c.req.valid('json').isResend,
        ),
      ),
  );
