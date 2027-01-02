import { Hono } from 'hono';
import { z } from 'zod';

import { allowGuest } from '../allowGuest';
import { input } from '../input';
import { sendResult } from '../sendResult';

import {
  setFavoriteForCurrentUserAction,
  setPlayedForCurrentUserAction,
} from '@/app/(main)/scenarios/[id]/actions';
import { getScenarioDetailViewModel } from '@/app/(main)/scenarios/[id]/viewModel';
import { getScenarioMasters } from '@/app/(main)/scenarios/viewModel';
import { ulidSchema } from '@/lib/ulidSchema';
import { ok } from '@/types/result';

const scenarioTarget = input('param', z.object({ scenarioId: ulidSchema }));

/** シナリオの一覧と詳細。読むだけならログインしていなくてもよい */
export const scenarioRoutes = new Hono()
  .get('/masters', allowGuest, async (c) =>
    sendResult(c, ok(await getScenarioMasters())),
  )
  .get(
    '/:scenarioId',
    allowGuest,
    // 形の違う ID は、失敗ではなく「見つからない」にする
    input('param', z.object({ scenarioId: z.string() })),
    async (c) =>
      sendResult(
        c,
        ok(await getScenarioDetailViewModel(c.req.valid('param').scenarioId)),
      ),
  )
  .put(
    '/:scenarioId/favorite',
    scenarioTarget,
    input('json', z.object({ isFavorite: z.boolean() })),
    async (c) =>
      sendResult(
        c,
        await setFavoriteForCurrentUserAction(
          c.req.valid('param').scenarioId,
          c.req.valid('json').isFavorite,
        ),
      ),
  )
  .put(
    '/:scenarioId/played',
    scenarioTarget,
    input('json', z.object({ isPlayed: z.boolean() })),
    async (c) =>
      sendResult(
        c,
        await setPlayedForCurrentUserAction(
          c.req.valid('param').scenarioId,
          c.req.valid('json').isPlayed,
        ),
      ),
  );
