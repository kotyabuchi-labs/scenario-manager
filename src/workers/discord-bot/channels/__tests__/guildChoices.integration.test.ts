import { PermissionFlagsBits } from 'discord-api-types/v10';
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

vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));

const LIST =
  'function:src/workers/discord-bot/index.ts#SessionChannelsService/listGuildChoices';
const CHECK =
  'function:src/workers/discord-bot/index.ts#SessionChannelsService/checkBotPermissions';
const MISSING =
  'function:src/workers/discord-bot/index.ts#SessionChannelsService/findMissingMembers';
const KEEPER_DISCORD_ID = '900000000000000002';
const BOT_DISCORD_ID = '200000000000000001';
const OWN_GUILD = '900000000000000011';
const OTHER_GUILD = '900000000000000012';
/** 頼んだ人が参加しているが、「チャンネルの管理」を持たないサーバー */
const VISITED_GUILD = '900000000000000013';
const KEEPER_ROLE = '900000000000000021';
const BOT_ROLE = '900000000000000022';
const OTHER_NAME = '他人の館';

describe.sequential('作る前の、サーバーと Bot の権限の確認', () => {
  test(
    '頼んだ人が参加していないサーバーと、確かめられないサーバーの情報を返さない',
    {
      meta: {
        ledger: {
          caseId: 'discord-channel-create-checks',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async ({ actors, session }, evidence) => {
          const admin = createIntegrationAdminClient();
          const keeperId = actors['keeper-only'].identity.appUserId;
          const now = new Date();
          const network = installDiscordBotNetwork({
            guildOwnerDiscordId: '900000000000000099',
            now,
            guilds: {
              [OWN_GUILD]: {
                name: '夜霧卓',
                roles: {
                  [KEEPER_ROLE]: PermissionFlagsBits.ManageChannels,
                  [BOT_ROLE]: PermissionFlagsBits.ViewChannel,
                },
                members: {
                  [KEEPER_DISCORD_ID]: [KEEPER_ROLE],
                  [BOT_DISCORD_ID]: [BOT_ROLE],
                },
              },
              [VISITED_GUILD]: {
                name: '見学の館',
                roles: { [BOT_ROLE]: PermissionFlagsBits.ViewChannel },
                members: {
                  [KEEPER_DISCORD_ID]: [],
                  [BOT_DISCORD_ID]: [BOT_ROLE],
                },
              },
              [OTHER_GUILD]: {
                name: OTHER_NAME,
                roles: { [BOT_ROLE]: PermissionFlagsBits.Administrator },
                members: { [BOT_DISCORD_ID]: [BOT_ROLE] },
              },
            },
          });
          const service = new SessionChannelsService(
            {
              waitUntil: () => {},
              passThroughOnException: () => {},
              props: {},
            },
            network.env,
          );
          const list = () =>
            runBotAt(now, () => service.listGuildChoices(keeperId, null));
          const check = (guildId: string) =>
            runBotAt(now, () => service.checkBotPermissions(keeperId, guildId));
          const findMissing = (guildId: string, appUserId = keeperId) =>
            runBotAt(now, () =>
              service.findMissingMembers(
                {
                  sessionId: session.sessionId,
                  guildId,
                  templateId: 'simple',
                  appUserId,
                },
                0,
              ),
            );
          /** 当てはまる通信だけを失敗させ、Discord に問い合わせた内容も返す */
          const withFailure = async <T>(
            path: string,
            operation: () => Promise<T>,
          ) => {
            const asked: string[] = [];
            const result = await network.withFault((request) => {
              if (request.service === 'discord') asked.push(request.path);
              return request.path.startsWith(path) ? 'fail' : null;
            }, operation);
            return { result, asked };
          };
          try {
            for (const { error } of [
              await admin
                .from('users')
                .update({ discord_account_id: KEEPER_DISCORD_ID })
                .eq('user_id', keeperId),
              await admin.from('discord_guilds').insert(
                [OWN_GUILD, OTHER_GUILD, VISITED_GUILD].map((guild_id) => ({
                  guild_id,
                  configured_by_discord_id: KEEPER_DISCORD_ID,
                })),
              ),
            ]) {
              expect(error).toBeNull();
            }

            const choices = await list();
            expect(choices).toMatchObject({
              success: true,
              data: {
                guilds: [
                  { guildId: OWN_GUILD, guildName: '夜霧卓', canManage: true },
                  {
                    guildId: VISITED_GUILD,
                    guildName: '見学の館',
                    canManage: false,
                  },
                ],
              },
            });
            expect(JSON.stringify(choices)).not.toContain(OTHER_NAME);
            expect(JSON.stringify(choices)).not.toContain(OTHER_GUILD);

            const unverified = await withFailure(
              `/guilds/${OTHER_GUILD}/members`,
              list,
            );
            expect(unverified.result).toMatchObject({
              success: false,
              error: { code: 'UNAVAILABLE' },
            });
            expect(JSON.stringify(unverified.result)).not.toContain(
              OTHER_GUILD,
            );

            expect(await withFailure('/users', list)).toMatchObject({
              result: { success: false, error: { code: 'UNAVAILABLE' } },
              asked: [],
            });
            completeIntegrationCheck(evidence, LIST, 'authorization');

            expect(await check(OWN_GUILD)).toMatchObject({
              success: true,
              data: {
                missing: expect.arrayContaining(['チャンネルの管理', '動画']),
              },
            });

            for (const guildId of [OTHER_GUILD, VISITED_GUILD]) {
              const denied = await check(guildId);
              expect(denied).toMatchObject({
                success: false,
                error: { code: 'FORBIDDEN' },
              });
              expect(JSON.stringify(denied)).not.toMatch(
                /他人の館|見学の館|動画/,
              );
            }

            const keeperPath = `/guilds/${OWN_GUILD}/members/${KEEPER_DISCORD_ID}`;
            expect(
              await withFailure(keeperPath, () => check(OWN_GUILD)),
            ).toMatchObject({
              result: { success: false, error: { code: 'UNAVAILABLE' } },
              asked: [keeperPath],
            });
            completeIntegrationCheck(evidence, CHECK, 'authorization');

            const missing = await findMissing(OWN_GUILD);
            expect(missing).toEqual({
              success: true,
              data: {
                notInGuild: ['E2E confirmed-player', 'E2E creator-only'],
                notLinked: [],
                nextOffset: null,
              },
            });
            // 確かめただけでは、ほかの主催者に「作成中」と見せない
            const { data: records } = await admin
              .from('session_discord_channels')
              .select('session_id')
              .eq('session_id', session.sessionId);
            expect(records).toEqual([]);
            for (const denied of [
              await findMissing(OTHER_GUILD),
              await findMissing(VISITED_GUILD),
              // 主催者でない人
              await findMissing(OWN_GUILD, '01J0000000000000000000ZZZZ'),
            ]) {
              expect(denied).toEqual({
                success: false,
                error: { code: 'FORBIDDEN', message: expect.any(String) },
              });
            }
            expect(
              await withFailure(keeperPath, () => findMissing(OWN_GUILD)),
            ).toMatchObject({
              result: { success: false, error: { code: 'UNAVAILABLE' } },
              asked: [keeperPath],
            });
            completeIntegrationCheck(evidence, MISSING, 'authorization');
          } finally {
            network.restore();
            const { error } = await admin
              .from('discord_guilds')
              .delete()
              .in('guild_id', [OWN_GUILD, OTHER_GUILD, VISITED_GUILD]);
            expect(error).toBeNull();
          }
        },
      );
    },
  );
});
