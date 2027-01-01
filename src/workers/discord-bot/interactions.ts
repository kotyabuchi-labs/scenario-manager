import {
  type APIInteraction,
  type APIInteractionResponse,
  ApplicationCommandType,
  InteractionResponseType,
  InteractionType,
} from 'discord-api-types/v10';

import {
  handleChannelsAutocomplete,
  handleChannelsButton,
  handleChannelsCommand,
} from './commands/channels';
import {
  handleChannelsDeleteAutocomplete,
  handleChannelsDeleteButton,
  handleChannelsDeleteCommand,
} from './commands/channelsDelete';
import {
  CHANNELS_COMMAND_NAME,
  CHANNELS_DELETE_COMMAND_NAME,
  SETUP_COMMAND_NAME,
} from './commands/definitions';
import { handleSetupCommand } from './commands/setup';
import { ephemeral } from './responses';

import type { DiscordBotEnv } from './env';

const UNKNOWN_COMMAND_RESPONSE = ephemeral('未対応のコマンドです。');

/**
 * 署名検証済みの Interaction を種類・コマンド名で振り分ける
 */
export const routeInteraction = async (
  interaction: APIInteraction,
  env: DiscordBotEnv,
): Promise<APIInteractionResponse> => {
  if (interaction.type === InteractionType.Ping) {
    return { type: InteractionResponseType.Pong };
  }
  if (interaction.type === InteractionType.ApplicationCommandAutocomplete) {
    if (interaction.data.name === CHANNELS_COMMAND_NAME) {
      return handleChannelsAutocomplete(interaction, env);
    }
    if (interaction.data.name === CHANNELS_DELETE_COMMAND_NAME) {
      return handleChannelsDeleteAutocomplete(interaction, env);
    }
  }
  if (interaction.type === InteractionType.MessageComponent) {
    return (
      handleChannelsButton(interaction, env) ??
      handleChannelsDeleteButton(interaction, env) ??
      UNKNOWN_COMMAND_RESPONSE
    );
  }
  if (
    interaction.type === InteractionType.ApplicationCommand &&
    interaction.data.type === ApplicationCommandType.ChatInput
  ) {
    // data.type の絞り込みが interaction 本体へ伝播しないため、ここで型を確定させる
    const chatInput = { ...interaction, data: interaction.data };
    if (chatInput.data.name === SETUP_COMMAND_NAME) {
      return handleSetupCommand(chatInput, env);
    }
    if (chatInput.data.name === CHANNELS_COMMAND_NAME) {
      return handleChannelsCommand(chatInput, env);
    }
    if (chatInput.data.name === CHANNELS_DELETE_COMMAND_NAME) {
      return handleChannelsDeleteCommand(chatInput, env);
    }
  }
  return UNKNOWN_COMMAND_RESPONSE;
};
