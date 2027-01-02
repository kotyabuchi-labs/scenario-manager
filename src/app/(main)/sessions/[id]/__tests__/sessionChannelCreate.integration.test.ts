import { getCloudflareContext } from '@opennextjs/cloudflare';
import { PermissionFlagsBits } from 'discord-api-types/v10';
import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import {
  checkBotPermissionsAction,
  createSessionChannelsAction,
  findMissingMembersAction,
  listChannelGuildsAction,
} from '../actions';

import { installDiscordBotNetwork } from '@/__tests__/helpers/discordBotNetwork';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { DETAIL_ACTIONS } from '@/__tests__/helpers/sessionDetailIntegration';
import { SessionChannelsService } from '@/workers/discord-bot';
import { createChannelsIfEveryoneCanJoin } from '@/workers/discord-bot/channels/service';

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
const CREATOR_DISCORD_ID = '900000000000000003';
const PLAYER_DISCORD_ID = '900000000000000004';
const BOT_DISCORD_ID = '200000000000000001';
const KEEPER_ROLE = '900000000000000021';
const BOT_ROLE = '900000000000000022';
const SHORT_BOT_ROLE = '900000000000000023';
/** チャンネルを作るのに要る権限。「接続」だけが足りないロールも用意する */
const SHORT_PERMISSIONS = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.SendMessagesInThreads,
  PermissionFlagsBits.CreatePublicThreads,
  PermissionFlagsBits.CreatePrivateThreads,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.Speak,
  PermissionFlagsBits.Stream,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.ManageRoles,
].reduce((sum, bit) => sum | bit, BigInt(0));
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
  roles: {
    [KEEPER_ROLE]: PermissionFlagsBits.ManageChannels,
    [BOT_ROLE]: SHORT_PERMISSIONS | PermissionFlagsBits.Connect,
    [SHORT_BOT_ROLE]: SHORT_PERMISSIONS,
  },
  members,
});
const GUILDS = Object.fromEntries(
  GUILD_IDS.map((guildId) => [
    guildId,
    guildNamed(OTHER_NAME, { [BOT_DISCORD_ID]: [SHORT_BOT_ROLE] }),
  ]),
);
GUILDS[OWN_GUILD] = guildNamed('夜霧卓', {
  [KEEPER_DISCORD_ID]: [KEEPER_ROLE],
  [CREATOR_DISCORD_ID]: [KEEPER_ROLE],
  [PLAYER_DISCORD_ID]: [],
  [BOT_DISCORD_ID]: [BOT_ROLE],
});
GUILDS[VISITED_GUILD] = guildNamed('見学の館', {
  [KEEPER_DISCORD_ID]: [],
  [BOT_DISCORD_ID]: [SHORT_BOT_ROLE],
});
GUILDS[LAST_GUILD] = guildNamed('週末の会', {
  [KEEPER_DISCORD_ID]: [KEEPER_ROLE],
  [BOT_DISCORD_ID]: [SHORT_BOT_ROLE],
});

/** 参加者全員の Discord とサーバーを用意し、アプリから本物の Bot の処理を呼べるようにする */
const withBot = async (
  { actors, journal, session }: NotificationIntegrationFixture,
  operation: (tools: {
    network: ReturnType<typeof installDiscordBotNetwork>;
    /** DB に残っている、チャンネルの作成の記録 */
    records: () => Promise<unknown>;
    as: <T>(actor: keyof typeof actors, action: () => Promise<T>) => Promise<T>;
  }) => Promise<void>,
) => {
  const admin = createIntegrationAdminClient();
  const records = async () => {
    const { data, error } = await admin
      .from('session_discord_channels')
      .select('guild_id, is_ready, template_id')
      .eq('session_id', session.sessionId);
    expect(error).toBeNull();
    return data;
  };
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
      ...(await Promise.all(
        (
          [
            ['keeper-only', KEEPER_DISCORD_ID],
            ['creator-only', CREATOR_DISCORD_ID],
            ['confirmed-player', PLAYER_DISCORD_ID],
          ] as const
        ).map(([actor, discord_account_id]) =>
          admin
            .from('users')
            .update({ discord_account_id })
            .eq('user_id', actors[actor].identity.appUserId),
        ),
      )),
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
      records,
      as: (actor, action) =>
        withIntegrationRequest(actors[actor], journal.ownerTag, action),
    });
  } finally {
    network.restore();
    const channels = await admin
      .from('session_discord_channels')
      .delete()
      .eq('session_id', session.sessionId);
    expect(channels.error).toBeNull();
    const guilds = await admin
      .from('discord_guilds')
      .delete()
      .in('guild_id', GUILD_IDS);
    expect(guilds.error).toBeNull();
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

  test(
    '選んだサーバーの Bot の権限と入れない人を確かめ、セッションの構成でチャンネルを作る',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-create-created',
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
          await withBot(fixture, async ({ network, records, as }) => {
            const check = (guildId: string) =>
              as('keeper-only', () =>
                checkBotPermissionsAction(sessionId, guildId),
              );
            expect(await check(LAST_GUILD)).toEqual({
              success: true,
              data: {
                missing: ['接続'],
                botInvite: {
                  applicationId: BOT_DISCORD_ID,
                  permissions: expect.stringMatching(/^\d+$/),
                },
              },
            });
            expect(await check(OWN_GUILD)).toMatchObject({
              success: true,
              data: { missing: [] },
            });
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.botPermissions,
              'response',
            );

            const findMissing = (guildId: string) =>
              as('keeper-only', () =>
                findMissingMembersAction(sessionId, guildId),
              );
            const everyoneCanJoin = {
              success: true,
              data: { notInGuild: [], notLinked: [] },
            };
            expect(await findMissing(LAST_GUILD)).toEqual({
              success: true,
              data: {
                notInGuild: ['E2E confirmed-player', 'E2E creator-only'],
                notLinked: [],
              },
            });
            expect(await findMissing(OWN_GUILD)).toEqual(everyoneCanJoin);
            // 確かめただけでは、作成中にも作成済みにもならない
            expect(await records()).toEqual([]);
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.missingMembers,
              'response',
            );

            const create = () =>
              as('keeper-only', () =>
                createSessionChannelsAction(sessionId, OWN_GUILD),
              );
            expect(await findMissing(`../guilds/${OWN_GUILD}`)).toMatchObject({
              success: false,
            });
            expect(
              await as('keeper-only', () =>
                createSessionChannelsAction(
                  sessionId,
                  `../guilds/${OWN_GUILD}`,
                ),
              ),
            ).toMatchObject({ success: false });
            expect(await records()).toEqual([]);
            // 途中で失敗したら、カテゴリも記録も残さない
            expect(
              await network.withFault(
                ({ service, method, body }) =>
                  service === 'discord' &&
                  method === 'POST' &&
                  body.includes('parent_id')
                    ? 'fail'
                    : null,
                create,
              ),
            ).toEqual({
              success: false,
              error: { message: 'チャンネルを作成できませんでした' },
            });
            expect(network.channels()).toEqual([]);
            expect(await records()).toEqual([]);

            expect(await create()).toEqual({ success: true });
            const made = network.channels();
            expect(made.map(({ name }) => name)).toEqual(
              expect.arrayContaining(['共通情報', '観戦', '密談場所1']),
            );
            const ready = [
              { guild_id: OWN_GUILD, is_ready: true, template_id: 'standard' },
            ];
            expect(await records()).toEqual(ready);

            // 作り終えたあとに頼んでも、増えない
            expect(await create()).toEqual({ success: true });
            expect(network.channels()).toEqual(made);
            expect(await records()).toEqual(ready);
            // 作り終えていれば、ほかのサーバーを選んでも確かめ直さない
            expect(await findMissing(LAST_GUILD)).toEqual(everyoneCanJoin);
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.missingMembers,
              'validation',
            );
            for (const aspect of ['persist', 'validation'] as const) {
              completeIntegrationCheck(
                evidence,
                DETAIL_ACTIONS.channelCreation,
                aspect,
              );
            }
          });
        },
      );
    },
  );

  test(
    '自分が作れないサーバーは、権限と入れない人の確認も作成も断り、サーバーの様子を返さない',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-create-guild-denied',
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
          await withBot(fixture, async ({ network, records, as }) => {
            // 参加しているが権限が無いサーバーと、参加していないサーバー
            for (const guildId of [VISITED_GUILD, LAST_OF_PAGE]) {
              expect(
                await as('keeper-only', () =>
                  checkBotPermissionsAction(sessionId, guildId),
                ),
              ).toEqual({
                success: false,
                error: { message: 'Botの権限を確認できませんでした' },
              });
              for (const run of [
                findMissingMembersAction,
                createSessionChannelsAction,
              ]) {
                expect(
                  await as<unknown>('keeper-only', () =>
                    run(sessionId, guildId),
                  ),
                ).toEqual({
                  success: false,
                  error: { message: 'チャンネルを作成できませんでした' },
                });
              }
            }
            expect(network.channels()).toEqual([]);
            expect(await records()).toEqual([]);
            for (const target of [
              DETAIL_ACTIONS.botPermissions,
              DETAIL_ACTIONS.missingMembers,
              DETAIL_ACTIONS.channelCreation,
            ]) {
              completeIntegrationCheck(evidence, target, 'authorization');
            }
          });
        },
      );
    },
  );

  test(
    'アプリと、ほかの主催者の /channels から同時に頼んでも、1組だけ作る',
    {
      meta: {
        ledger: {
          caseId: 'session-channel-create-once',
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
          await withBot(fixture, async ({ network, records, as }) => {
            const create = () =>
              createSessionChannelsAction(sessionId, OWN_GUILD);
            const fromApp = await as('keeper-only', () =>
              Promise.all([
                create(),
                create(),
                createChannelsIfEveryoneCanJoin(network.env, {
                  sessionId,
                  guildId: OWN_GUILD,
                  templateId: null,
                  appUserId: fixture.actors['creator-only'].identity.appUserId,
                }),
              ]),
            );
            expect(fromApp.slice(0, 2)).toEqual([
              { success: true },
              { success: true },
            ]);
            expect(
              network.channels().filter(({ parent_id }) => isNil(parent_id)),
            ).toHaveLength(1);
            expect(await records()).toEqual([
              expect.objectContaining({ guild_id: OWN_GUILD, is_ready: true }),
            ]);
            completeIntegrationCheck(
              evidence,
              DETAIL_ACTIONS.channelCreation,
              'atomicity',
            );
          });
        },
      );
    },
  );

  for (const variant of ['anonymous', 'confirmed-player', 'outsider'] as const)
    test(
      `主催者でない人の、作成先と権限と入れない人の確認と作成は、Bot に頼まずに断る（${variant}）`,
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
            await withBot(fixture, async ({ network, records, as }) => {
              const asked: string[] = [];
              for (const [target, run] of [
                [
                  DETAIL_ACTIONS.channelGuilds,
                  () => listChannelGuildsAction(sessionId),
                ],
                [
                  DETAIL_ACTIONS.botPermissions,
                  () => checkBotPermissionsAction(sessionId, OWN_GUILD),
                ],
                [
                  DETAIL_ACTIONS.missingMembers,
                  () => findMissingMembersAction(sessionId, OWN_GUILD),
                ],
                [
                  DETAIL_ACTIONS.channelCreation,
                  () => createSessionChannelsAction(sessionId, OWN_GUILD),
                ],
              ] as const) {
                const denied = await network.withFault(
                  ({ service, path }) => {
                    if (service === 'discord') asked.push(path);
                    return null;
                  },
                  () => as<unknown>(variant, run),
                );
                expect(denied).toMatchObject({
                  success: false,
                  error:
                    variant === 'anonymous'
                      ? { reason: 'unauthenticated' }
                      : { message: 'この操作を行う権限がありません' },
                });
                completeIntegrationCheck(evidence, target, 'authorization');
              }
              expect(asked).toEqual([]);
              expect(network.channels()).toEqual([]);
              expect(await records()).toEqual([]);
            });
          },
        );
      },
    );
});
