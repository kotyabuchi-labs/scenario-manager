import { ApplicationCommandType } from 'discord-api-types/v10';
import { equals, sort, sortBy } from 'ramda';
import { z } from 'zod';

import { getJson, requestJson } from '../discordApi';
import { COMMAND_DEFINITIONS } from './definitions';

import { err, ok, type Result } from '@/types/result';

import type { DiscordBotEnv } from '../env';

/** 順番に意味の無い番号の一覧 */
const idsSchema = z
  .array(z.number())
  .transform((ids) => sort((a, b) => a - b, ids));

const optionSchema = z.object({
  type: z.number(),
  name: z.string(),
  description: z.string(),
  required: z.boolean().default(false),
  autocomplete: z.boolean().default(false),
  channel_types: idsSchema.default([]),
});

/**
 * 定義と、Discord に登録されている内容を、比べられる形にそろえる。
 * Discord は、送っていない項目（id・version など）を足し、既定値の項目を省いて返すので、
 * 定義で使う項目だけを取り出して既定値を補う。定義で新しい項目を使うときは、ここにも足す
 */
const commandsSchema = z
  .array(
    z.object({
      type: z.number().default(ApplicationCommandType.ChatInput),
      name: z.string(),
      description: z.string(),
      default_member_permissions: z.string().nullable().default(null),
      contexts: idsSchema.nullable().default(null),
      options: z.array(optionSchema).default([]),
    }),
  )
  .transform((commands) => sortBy(({ name }) => name, commands));

const DEFINED_COMMANDS = commandsSchema.parse(COMMAND_DEFINITIONS);

/** Discord の応答が、定義どおりに登録された内容か */
const matchesDefinitions = (response: unknown): Result<boolean> => {
  const commands = commandsSchema.safeParse(response);
  return commands.success
    ? ok(equals(commands.data, DEFINED_COMMANDS))
    : err(commands.error);
};

/**
 * Discord に登録されているコマンドが定義と違うときだけ、定義で上書きする。
 * Discord API を呼ぶのは、同じなら1回、違えば2回
 */
export const syncCommands = async (
  env: DiscordBotEnv,
): Promise<Result<void>> => {
  const path = `/applications/${env.DISCORD_APPLICATION_ID}/commands`;
  const current = await getJson(env, path);
  if (!current.success) return current;
  const isCurrent = matchesDefinitions(current.data);
  if (!isCurrent.success) return isCurrent;
  if (isCurrent.data) return ok(undefined);

  const updated = await requestJson(env, 'PUT', path, COMMAND_DEFINITIONS);
  if (!updated.success) return updated;
  const isUpdated = matchesDefinitions(updated.data);
  if (!isUpdated.success) return isUpdated;
  // このままだと定期処理のたびに登録し直すので、気づけるようにする
  return isUpdated.data
    ? ok(undefined)
    : err(new Error('登録したあとの内容が、コマンドの定義と違います'));
};
