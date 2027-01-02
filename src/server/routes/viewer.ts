import { Hono } from 'hono';
import { z } from 'zod';

import { allowGuest } from '../allowGuest';
import { input } from '../input';
import { sendResult } from '../sendResult';

import { logout } from '@/app/(auth)/logout/actions';
import { answerDiscordDm } from '@/app/(main)/_components/DiscordDmPrompt/actions';
import { discordDmAnswerSchema } from '@/app/(main)/_components/DiscordDmPrompt/schema';
import { getMainLayoutViewModel } from '@/app/(main)/viewModel';
import { ok } from '@/types/result';

/** ログインしている人自身についての操作 */
export const viewerRoutes = new Hono()
  // ログインしていない人にも、外枠はそのことを伝える
  .get('/', allowGuest, async (c) =>
    sendResult(c, ok(await getMainLayoutViewModel())),
  )
  .put(
    '/discord-dm',
    input(
      'json',
      z.object({ answer: discordDmAnswerSchema, isResend: z.boolean() }),
    ),
    async (c) => {
      const { answer, isResend } = c.req.valid('json');
      return sendResult(c, await answerDiscordDm(answer, isResend));
    },
  )
  // ログインが切れたあとに押しても、ログアウトできたものとして扱う
  .post('/logout', allowGuest, async (c) => sendResult(c, await logout()));
