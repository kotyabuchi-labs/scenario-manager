import { z } from 'zod';

import { sessionFormSchema } from './schema';

import { HandoutTypes } from '@/db/enum';

import type { UserSummary } from '../memberSearch/actions';
import type { ScenarioSummary } from './interface';

const scenarioSchema = z.object({
  scenarioId: z.string(),
  name: z.string(),
  author: z.string().nullable(),
  minPlayer: z.number().nullable(),
  maxPlayer: z.number().nullable(),
  minPlaytime: z.number().nullable(),
  maxPlaytime: z.number().nullable(),
  handoutType: z.enum([
    HandoutTypes.NONE.value,
    HandoutTypes.PUBLIC.value,
    HandoutTypes.SECRET.value,
  ]),
  scenarioImageUrl: z.string().nullable(),
  systemName: z.string(),
  systemColor: z.string(),
}) satisfies z.ZodType<ScenarioSummary>;

const memberSchema = z.object({
  user_id: z.string(),
  user_name: z.string(),
  nickname: z.string(),
  image: z.string().nullable(),
}) satisfies z.ZodType<UserSummary>;

/** ログインし直したあとに戻す入力。選んだシナリオと招待した人は、ID だけでは表示できないので一緒に残す。 */
const sessionDraftSchema = z.object({
  values: sessionFormSchema,
  scenario: scenarioSchema.nullable(),
  members: z.array(memberSchema),
});

export type SessionDraft = z.infer<typeof sessionDraftSchema>;

export const parseSessionDraft = (value: unknown) =>
  sessionDraftSchema.safeParse(value).data;
