import { getCloudflareContext } from '@opennextjs/cloudflare';
import { PermissionFlagsBits } from 'discord-api-types/v10';
import { describe, expect, test, vi } from 'vitest';

import { listChannelGuildsAction } from '../actions';

import { installDiscordBotNetwork } from '@/__tests__/helpers/discordBotNetwork';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { DETAIL_ACTIONS } from '@/__tests__/helpers/sessionDetailIntegration';
import { SessionChannelsService } from '@/workers/discord-bot';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';

vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext: vi.fn() }));
vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));

const KEEPER_DISCORD_ID = '900000000000000002';
const KEEPER_ROLE = '900000000000000021';
/** Bot は1回に20件ずつ調べるので、2回に分かれる数にする */
const GUILD_IDS = Array.from(
  { length: 21 },
  (_, index) => `9000000000000001${String(index).padStart(2, '0')}`,
);
const [OWN_GUILD = '', VISITED_GUILD = ''] = GUILD_IDS;
/** 1回目の最後に調べるサーバー。続きの位置に使われるが、頼んだ人は参加していない */
const LAST_OF_PAGE = GUILD_IDS[19] ?? '';
const LAST_GUILD = GUILD_IDS[20] ?? '';
const OTHER_NAME = '他人の館';

const guildNamed = (name: string, members: Record<string, string[]>) => ({
  name,
  roles: { [KEEPER_ROLE]: PermissionFlagsBits.ManageChannels },
  members,
});
const GUILDS = Object.fromEntries(
  GUILD_IDS.map((guildId) => [guildId, guildNamed(OTHER_NAME, {})]),
);
GUILDS[OWN_GUILD] = guildNamed('夜霧卓', {
  [KEEPER_DISCORD_ID]: [KEEPER_ROLE],
});
GUILDS[VISITED_GUILD] = guildNamed('見学の館', { [KEEPER_DISCORD_ID]: [] });
GUILDS[LAST_GUILD] = guildNamed('週末の会', {
  [KEEPER_DISCORD_ID]: [KEEPER_ROLE],
});

/** GM の Discord とサーバーを用意し、アプリから本物の Bot の処理を呼べるようにする */
const withBot = async (
  { actors, journal }: NotificationIntegrationFixture,
  operation: (tools: {
    network: ReturnType<typeof installDiscordBotNetwork>;
    as: <T>(actor: keyof typeof actors, action: () => Promise<T>) => Promise<T>;
  }) => Promise<void>,
) => {
  const admin = createIntegrationAdminClient();
  const network = installDiscordBotNetwork({
    guildOwnerDiscordId: '900000000000000099',
    now: new Date(),
    guilds: GUILDS,
  });
  const ctx = {
    waitUntil: () => {},
    passThroughOnException: () => {},
    props: {},
  };
  vi.mocked(getCloudflareContext).mockReturnValue({
    env: { DISCORD_BOT: new SessionChannelsService(ctx, network.env) },
  } as unknown as ReturnType<typeof getCloudflareContext>);
  try {
    for (const { error } of [
      await admin
        .from('users')
        .update({ discord_account_id: KEEPER_DISCORD_ID })
        .eq('user_id', actors['keeper-only'].identity.appUserId),
      await admin.from('discord_guilds').insert(
        GUILD_IDS.map((guild_id) => ({
          guild_id,
          configured_by_discord_id: KEEPER_DISCORD_ID,
        })),
      ),
    ]) {
      expect(error).toBeNull();
    }
    await operation({
      network,
      as: (actor, action) =>
        withIntegrationRequest(actors[actor], journal.ownerTag, action),
    });
  } finally {
    network.restore();
    const { error } = await admin
      .from('discord_guilds')
      .delete()
      .in('guild_id', GUILD_IDS);
    expect(error).toBeNull();
  }
};

describe.sequential('セッション詳細からの、Discord のチャンネルの作成', () => {
  test(
    '作成先には自分が参加しているサーバーだけを返し、ほかのサーバーは名前も ID も返さない',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-create-guilds',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          const { sessionId } = fixture.session;
          await withBot(fixture, async ({ network, as }) => {
            const list = () =>
              as('keeper-only', () => listChannelGuildsAction(sessionId));
            const choices = await list();
            expect(choices).toEqual({
              success: true,
              data: {
                status: 'linked',
                guilds: [
                  { guildId: OWN_GUILD, guildName: '夜霧卓', canManage: true },
                  {
                    guildId: VISITED_GUILD,
                    guildName: '見学の館',
                    canManage: false,
                  },
                  {
                    guildId: LAST_GUILD,
                    guildName: '週末の会',
                    canManage: true,
                  },
                ],
                botInvite: {
                  applicationId: network.env.DISCORD_APPLICATION_ID,
                  permissions: expect.stringMatching(/^\d+$/),
                },
              },
            });
            expect(JSON.stringify(choices)).not.toContain(OTHER_NAME);
            expect(JSON.stringify(choices)).not.toContain(LAST_OF_PAGE);
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.channelGuilds,
              'response',
            );

            // 参加しているかを確かめられないサーバーがあることも伝えない
            const unverified = await network.withFault(
              ({ path }) =>
                path.startsWith(`/guilds/${LAST_OF_PAGE}`) ? 'fail' : null,
              list,
            );
            expect(unverified).toEqual({
              success: false,
              error: { message: 'サーバーを取得できませんでした' },
            });
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.channelGuilds,
              'authorization',
            );
          });
        },
      );
    },
  );

  for (const variant of ['anonymous', 'confirmed-player', 'outsider'] as const)
    test(
      `主催者でない人には、作成先を Bot に聞かずに断る（${variant}）`,
      {
        meta: {
          ledger: {
            caseId: 'session-channel-create-denied',
            variant,
            binding: 'main',
          },
        },
      },
      async (context) => {
        await withNotificationIntegrationFixture(
          context,
          [{ role: 'operator', actor: variant }],
          async (fixture, evidence) => {
            const { sessionId } = fixture.session;
            await withBot(fixture, async ({ network, as }) => {
              const asked: string[] = [];
              const denied = await network.withFault(
                ({ service, path }) => {
                  if (service === 'discord') asked.push(path);
                  return null;
                },
                () => as(variant, () => listChannelGuildsAction(sessionId)),
              );
              expect(denied).toMatchObject({
                success: false,
                error:
                  variant === 'anonymous'
                    ? { reason: 'unauthenticated' }
                    : { message: 'この操作を行う権限がありません' },
              });
              expect(asked).toEqual([]);
              completeIntegrationCheck(
                evidence,
                DETAIL_ACTIONS.channelGuilds,
                'authorization',
              );
            });
          },
        );
      },
    );
});
