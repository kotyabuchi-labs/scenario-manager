import { Hono } from 'hono';
import { z } from 'zod';

import { allowGuest } from '../allowGuest';
import { input } from '../input';
import { sendResult } from '../sendResult';

import {
  checkUserNameAvailability,
  leaveSignup,
  registerUser,
} from '@/components/blocks/SignupModal/actions';
import { registerUserSchema } from '@/components/blocks/SignupModal/schema';
import { userNameSchema } from '@/lib/profileFields';

/** まだ登録していない人が使うので、どれも登録済みの利用者であることを求めない */
export const signupRoutes = new Hono()
  .get(
    '/user-name',
    allowGuest,
    input('query', z.object({ userName: userNameSchema })),
    async (c) =>
      sendResult(
        c,
        await checkUserNameAvailability(c.req.valid('query').userName),
      ),
  )
  .post(
    '/',
    allowGuest,
    input(
      'json',
      z.object({ input: registerUserSchema, isResend: z.boolean() }),
    ),
    async (c) => {
      const { input: values, isResend } = c.req.valid('json');
      return sendResult(c, await registerUser(values, isResend));
    },
  )
  .delete('/', allowGuest, async (c) => sendResult(c, await leaveSignup()));
