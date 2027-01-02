import {
  type APIInteraction,
  ApplicationCommandOptionType,
  ApplicationCommandType,
  ComponentType,
  InteractionType,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';
import { vi } from 'vitest';
import { z } from 'zod';

import { routeInteraction } from '../../interactions';

import { waitUntil } from 'cloudflare:workers';

import type { DiscordBotEnv } from '../../env';

/** 実行した人と場所 */
type Invoker = { guildId: string; discordUserId: string };

const invokedBy = ({ guildId, discordUserId }: Invoker) => ({
  guild_id: guildId,
  member: { user: { id: discordUserId }, permissions: '16' },
});

/** 裏の処理が終わるまで待ち、すぐに返した応答を返す */
const runInteraction = async (env: DiscordBotEnv, interaction: unknown) => {
  const response = await routeInteraction(interaction as APIInteraction, env);
  await vi.mocked(waitUntil).mock.lastCall?.[0];
  return response;
};

/** /channels を実行する */
export const runChannelsCommand = (
  env: DiscordBotEnv,
  by: Invoker,
  options: { session: string; template?: string | undefined },
) =>
  runInteraction(env, {
    type: InteractionType.ApplicationCommand,
    token: 'token-1',
    ...invokedBy(by),
    data: {
      name: 'channels',
      type: ApplicationCommandType.ChatInput,
      options: Object.entries(options).flatMap(([name, value]) =>
        isNil(value)
          ? []
          : [{ name, type: ApplicationCommandOptionType.String, value }],
      ),
    },
  });

const replySchema = z.object({
  components: z.array(
    z.object({
      components: z.array(
        z.object({ label: z.string(), custom_id: z.string() }),
      ),
    }),
  ),
});

/** 返信にあるボタンを押す */
export const pressButton = (
  env: DiscordBotEnv,
  by: Invoker,
  reply: unknown,
  label: string,
) => {
  const button = replySchema
    .parse(reply)
    .components.flatMap(({ components }) => components)
    .find((found) => found.label === label);
  if (isNil(button)) throw new Error(`ボタンがありません: ${label}`);
  return runInteraction(env, {
    type: InteractionType.MessageComponent,
    token: 'token-2',
    ...invokedBy(by),
    data: { component_type: ComponentType.Button, custom_id: button.custom_id },
  });
};
