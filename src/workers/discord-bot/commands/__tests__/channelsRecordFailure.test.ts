import {
  type APIInteraction,
  ApplicationCommandOptionType,
  ApplicationCommandType,
  InteractionType,
} from 'discord-api-types/v10';
import { describe, expect, it, vi } from 'vitest';

import {
  fetchGuildAccess,
  fetchGuildMemberIds,
} from '../../channels/guildAccess';
import {
  acquireCreationLock,
  completeCreation,
  fetchConfirmedMembers,
  fetchCreationSession,
  fetchDiscordIds,
  fetchRequester,
  recordCategory,
  recordCategoryName,
  releaseCreationLock,
} from '../../channels/repository';
import { routeInteraction } from '../../interactions';
import { fetchAppUserIdByDiscordId } from '../channelsRepository';

import { waitUntil } from 'cloudflare:workers';
import { err, ok } from '@/types/result';

import type { DiscordBotEnv } from '../../env';

vi.mock('cloudflare:workers', () => ({ waitUntil: vi.fn() }));
vi.mock('../../channels/repository');
vi.mock('../../channels/guildAccess');
vi.mock('../channelsRepository');

const env = {
  DISCORD_APPLICATION_ID: '200000000000000001',
  DISCORD_BOT_TOKEN: 'token',
} as DiscordBotEnv;
const SESSION = '01J00000000000000000000001';
const GM = '01J00000000000000000000002';
const GM_DISCORD = '300000000000000002';

const command = {
  type: InteractionType.ApplicationCommand,
  token: 'token-1',
  guild_id: '100000000000000001',
  member: { user: { id: GM_DISCORD }, permissions: '16' },
  data: {
    name: 'channels',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'session',
        type: ApplicationCommandOptionType.String,
        value: SESSION,
      },
    ],
  },
} as unknown as APIInteraction;

describe('/channels の作成結果の返信', () => {
  it(
    '作成の結果を記録できなければ、作成できたとは返信しない',
    { meta: { criteria: ['discord.error.channel-create'] } },
    async () => {
      vi.mocked(fetchAppUserIdByDiscordId).mockResolvedValue(ok(GM));
      vi.mocked(fetchRequester).mockResolvedValue(
        ok({
          discord_account_id: GM_DISCORD,
          discord_channel_templates: [],
        }),
      );
      vi.mocked(fetchCreationSession).mockResolvedValue(
        ok({
          game_session_id: SESSION,
          session_name: '卓A',
          session_phase: 'RECRUITING',
          schedule_phase: 'ADJUSTING',
          manager_ids: [GM],
          created_by_id: GM,
          max_participant_count: 5,
          remaining_seat_count: 2,
          schedule_date: null,
          game_schedule_time_blocks: [],
          session_channel_templates: null,
        }),
      );
      vi.mocked(fetchConfirmedMembers).mockResolvedValue(ok([]));
      vi.mocked(fetchDiscordIds).mockResolvedValue(ok([]));
      vi.mocked(fetchGuildAccess).mockResolvedValue(
        ok({ guildName: 'TRPG 鯖', canManageChannels: true }),
      );
      vi.mocked(fetchGuildMemberIds).mockResolvedValue(ok(new Set()));
      vi.mocked(acquireCreationLock).mockResolvedValue(
        ok({ status: 'ACQUIRED' }),
      );
      vi.mocked(recordCategory).mockResolvedValue(ok(undefined));
      vi.mocked(recordCategoryName).mockResolvedValue(ok(undefined));
      vi.mocked(releaseCreationLock).mockResolvedValue(ok(undefined));
      vi.mocked(completeCreation)
        .mockResolvedValueOnce(ok(undefined))
        .mockResolvedValueOnce(err(new Error('db down')));

      const replies: string[] = [];
      vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        if (init.method === 'PATCH' && url.includes('/webhooks/')) {
          replies.push(JSON.parse(String(init.body)).content);
        }
        return Response.json(
          init.method === 'GET' ? [] : { id: '500000000000000001' },
        );
      });
      const run = async () => {
        await routeInteraction(command, env);
        await vi.mocked(waitUntil).mock.lastCall?.[0];
      };

      await run();
      expect(replies.at(-1)).toContain('チャンネルを作成しました');

      await run();
      expect(replies).toHaveLength(2);
      expect(replies.at(-1)).toBe(
        'Discord またはサーバーと通信できず、チャンネルを作成できませんでした。',
      );
      vi.unstubAllGlobals();
    },
  );
});
