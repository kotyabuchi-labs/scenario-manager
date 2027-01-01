import { PermissionFlagsBits } from 'discord-api-types/v10';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import { SessionChannelsService } from '../../index';

import {
  installDiscordBotNetwork,
  runBotAt,
} from '@/__tests__/helpers/discordBotNetwork';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { NEW_CHANNEL } from '@/lib/channelTemplates/presets';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';

vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));

const CREATE =
  'function:src/workers/discord-bot/index.ts#SessionChannelsService/createSessionChannels';
const GUILD = '900000000000000011';
/** セッションの GM・確定した PL・確定した観戦者 */
const KEEPER = '900000000000000012';
const PLAYER = '900000000000000013';
const SPECTATOR = '900000000000000014';

const channel = (
  name: string,
  overrides: Partial<TemplateChannel>,
): TemplateChannel => ({ ...NEW_CHANNEL, name, ...overrides });

const everyone = { spectatorAccess: 'write' } as const;
const readOnly = { playerAccess: 'read' } as const;
const CHANNELS = [
  channel('everyone-text', everyone),
  channel('everyone-voice', { ...everyone, kind: 'voice' }),
  channel('players-text', {}),
  channel('players-voice', { kind: 'voice' }),
  channel('pc1', { target: 'slots', slots: [1] }),
  channel('pc8', { target: 'slots', slots: [8] }),
  channel('read-text', readOnly),
  channel('read-voice', { ...readOnly, kind: 'voice' }),
  channel('spectators-read', { spectatorAccess: 'read' }),
  channel('spectators-only', {
    playerAccess: 'hidden',
    spectatorAccess: 'write',
  }),
  channel('spectators-only-read', {
    playerAccess: 'hidden',
    spectatorAccess: 'read',
  }),
  channel('keepers', { playerAccess: 'hidden' }),
];

type Overwrite = { id: string; allow: string; deny: string };

/** 権限の名前を並べる */
const namesOf = (bits: string) =>
  Object.entries(PermissionFlagsBits)
    .filter(([, bit]) => (BigInt(bits) & bit) !== BigInt(0))
    .map(([name]) => name);

describe.sequential('Discord のチャンネルに付く権限', () => {
  test(
    'PL と観戦者にはそれぞれ選んだ権限だけが付き、GM は全部に投稿でき、参加していない人には見えない',
    {
      meta: {
        ledger: {
          caseId: 'discord-channel-access',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async ({ actors, session: { sessionId } }, evidence) => {
          const admin = createIntegrationAdminClient();
          const keeperId = actors['keeper-only'].identity.appUserId;
          const templateId = ulid();
          const now = new Date();
          const network = installDiscordBotNetwork({
            guildOwnerDiscordId: KEEPER,
            now,
          });
          const service = new SessionChannelsService(
            {
              waitUntil: () => {},
              passThroughOnException: () => {},
              props: {},
            },
            network.env,
          );
          const linkDiscord = (
            actor: 'keeper-only' | 'confirmed-player' | 'creator-only',
            discordId: string,
          ) =>
            admin
              .from('users')
              .update({ discord_account_id: discordId })
              .eq('user_id', actors[actor].identity.appUserId);

          try {
            for (const { error } of [
              await linkDiscord('keeper-only', KEEPER),
              await linkDiscord('confirmed-player', PLAYER),
              await linkDiscord('creator-only', SPECTATOR),
              await admin.from('discord_guilds').insert({
                guild_id: GUILD,
                configured_by_discord_id: KEEPER,
              }),
              await admin.from('discord_channel_templates').insert({
                template_id: templateId,
                owner_user_id: keeperId,
                name: '権限の組み合わせ',
                channels: CHANNELS,
              }),
            ]) {
              expect(error).toBeNull();
            }

            const created = await runBotAt(now, () =>
              service.createSessionChannels({
                sessionId,
                guildId: GUILD,
                templateId,
                appUserId: keeperId,
              }),
            );
            expect(created).toMatchObject({ success: true });

            const overwritesOf = (name: string): Overwrite[] =>
              network.channels().find((found) => found.name === name)
                ?.permission_overwrites ?? [];
            const allowedTo = (name: string, id: string) =>
              namesOf(
                overwritesOf(name).find((found) => found.id === id)?.allow ??
                  '0',
              );
            const deniedTo = (name: string, id: string) =>
              namesOf(
                overwritesOf(name).find((found) => found.id === id)?.deny ??
                  '0',
              );
            const expectWrite = (name: string, id: string) => {
              expect(allowedTo(name, id), `${name} ${id}`).toEqual(
                expect.arrayContaining([
                  'ViewChannel',
                  'SendMessages',
                  'Connect',
                  'Speak',
                ]),
              );
              expect(deniedTo(name, id)).toEqual([]);
            };
            const expectHidden = (name: string, id: string) =>
              expect(
                overwritesOf(name).some((found) => found.id === id),
                `${name} ${id}`,
              ).toBe(false);
            const expectReadText = (name: string, id: string) => {
              expect(allowedTo(name, id).toSorted(), `${name} ${id}`).toEqual([
                'ReadMessageHistory',
                'ViewChannel',
              ]);
              expect(deniedTo(name, id).toSorted()).toEqual([
                'CreatePrivateThreads',
                'CreatePublicThreads',
                'SendMessages',
                'SendMessagesInThreads',
              ]);
            };

            for (const { name } of CHANNELS) {
              // サーバーの全員を閉じ、GM だけはどこでも投稿できる
              expect(deniedTo(name, GUILD)).toEqual(['ViewChannel']);
              expect(allowedTo(name, GUILD)).toEqual([]);
              expectWrite(name, KEEPER);
              const known = [
                GUILD,
                network.env.DISCORD_APPLICATION_ID,
                KEEPER,
                PLAYER,
                SPECTATOR,
              ];
              expect(
                overwritesOf(name).filter(({ id }) => !known.includes(id)),
              ).toEqual([]);
            }

            for (const name of ['everyone-text', 'everyone-voice']) {
              expectWrite(name, PLAYER);
              expectWrite(name, SPECTATOR);
            }
            for (const name of ['players-text', 'players-voice', 'pc1']) {
              expectWrite(name, PLAYER);
              expectHidden(name, SPECTATOR);
            }
            expectHidden('pc8', PLAYER);
            expectHidden('pc8', SPECTATOR);

            expectReadText('read-text', PLAYER);
            expectHidden('read-text', SPECTATOR);
            expect(allowedTo('read-voice', PLAYER)).toEqual(
              expect.arrayContaining(['ViewChannel', 'Connect']),
            );
            expect(deniedTo('read-voice', PLAYER).toSorted()).toEqual([
              'SendMessages',
              'Speak',
              'Stream',
            ]);
            expectHidden('read-voice', SPECTATOR);

            expectWrite('spectators-read', PLAYER);
            expectReadText('spectators-read', SPECTATOR);
            expectHidden('spectators-only', PLAYER);
            expectWrite('spectators-only', SPECTATOR);
            expectHidden('spectators-only-read', PLAYER);
            expectReadText('spectators-only-read', SPECTATOR);
            expectHidden('keepers', PLAYER);
            expectHidden('keepers', SPECTATOR);
          } finally {
            network.restore();
            // 作成の記録は、サーバーの行と一緒に消える
            for (const { error } of [
              await admin.from('discord_guilds').delete().eq('guild_id', GUILD),
              await admin
                .from('discord_channel_templates')
                .delete()
                .eq('template_id', templateId),
            ]) {
              expect(error).toBeNull();
            }
          }
          completeIntegrationCheck(evidence, CREATE, 'authorization');
        },
      );
    },
  );
});
