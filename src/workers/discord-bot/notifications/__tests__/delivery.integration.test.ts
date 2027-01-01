import { GoTrueClient } from '@supabase/supabase-js';
import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  InteractionType,
  PermissionFlagsBits,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import {
  SETUP_COMMAND_NAME,
  SETUP_OPTION_NOTIFY_CHANNEL,
} from '../../commands/definitions';
import worker from '../../index';
import { HOUR_MS } from '../constants';

import {
  installDiscordBotNetwork,
  runBotAt,
} from '@/__tests__/helpers/discordBotNetwork';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  readFixtureUsers,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { withIntegrationRequest } from '@/__tests__/helpers/integrationRequest';
import { GET as authCallback } from '@/app/(auth)/auth/callback/route';
import { createClient } from '@/lib/supabase/server';

import type { NotificationIntegrationFixture } from '@/__tests__/helpers/integrationFixture';
import type { DiscordBotEnv } from '../../env';

vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));

const RUN = 'function:src/workers/discord-bot/index.ts#default/scheduled';
/** 通知の Cron（wrangler.jsonc の triggers.crons） */
const NOTIFICATION_CRON = '*/10 * * * *';
const KEEPER_DISCORD_ID = '900000000000000011';
const PLAYER_DISCORD_ID = '900000000000000012';
const HALF_HOUR_MS = 30 * 60 * 1000;
const GUILD_ID = '900000000000000021';

const runScheduled = (env: DiscordBotEnv, now: Date) =>
  runBotAt(now, () =>
    worker.scheduled(
      {
        cron: NOTIFICATION_CRON,
        scheduledTime: now.getTime(),
        noRetry: () => {},
      },
      env,
    ),
  );

/** GM とプレイヤーの Discord をつなぎ、Bot の通信を受けて操作する */
const withBot = async (
  { actors }: NotificationIntegrationFixture,
  now: Date,
  /** 2人とも DM 通知を受け取る設定にするか。false なら未回答のまま */
  isDmEnabled: boolean,
  operation: (
    network: ReturnType<typeof installDiscordBotNetwork>,
    admin: ReturnType<typeof createIntegrationAdminClient>,
  ) => Promise<void>,
) => {
  const admin = createIntegrationAdminClient();
  for (const [kind, discordId] of [
    ['keeper-only', KEEPER_DISCORD_ID],
    ['confirmed-player', PLAYER_DISCORD_ID],
  ] as const) {
    const { error } = await admin
      .from('users')
      .update({
        discord_account_id: discordId,
        ...(isDmEnabled && { discord_dm_enabled: true }),
      })
      .eq('user_id', actors[kind].identity.appUserId);
    expect(error).toBeNull();
  }
  const network = installDiscordBotNetwork({
    guildOwnerDiscordId: KEEPER_DISCORD_ID,
    now,
  });
  try {
    await operation(network, admin);
  } finally {
    network.restore();
    // 通知のキーには、宛先の利用者の ID が入る
    for (const kind of ['keeper-only', 'confirmed-player'] as const) {
      const removed = await admin
        .from('discord_notification_log')
        .delete()
        .like('notification_key', `%${actors[kind].identity.appUserId}%`);
      expect(removed.error).toBeNull();
    }
  }
};

/** 認証から戻ったときの処理を通す。Discord の認証そのものは、済んだことにする。 */
const loginWithDiscord = ({
  actors,
  journal,
}: NotificationIntegrationFixture) =>
  withIntegrationRequest(actors['keeper-only'], journal.ownerTag, async () => {
    const { auth } = await createClient();
    const { data } = await auth.getSession();
    if (isNil(data.session)) throw new Error('ログインしていません');
    const exchange = vi
      .spyOn(GoTrueClient.prototype, 'exchangeCodeForSession')
      .mockResolvedValue({
        data: { session: data.session, user: data.session.user },
        error: null,
      });
    try {
      const response = await authCallback(
        new Request('https://e2e.example/auth/callback?code=code'),
      );
      expect(exchange).toHaveBeenCalledOnce();
      return await response.text();
    } finally {
      exchange.mockRestore();
    }
  });

/** Discord から届く、署名の付いた /setup。GM が自分のサーバーに Bot をつなぐ。 */
const setUpGuild = async (env: DiscordBotEnv, now: Date) => {
  const keys = await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ]);
  if (!('privateKey' in keys)) throw new Error('鍵の組を作れませんでした');
  const publicKey = await crypto.subtle.exportKey('raw', keys.publicKey);
  const timestamp = String(now.getTime() / 1000);
  const body = JSON.stringify({
    type: InteractionType.ApplicationCommand,
    guild_id: GUILD_ID,
    member: {
      permissions: String(PermissionFlagsBits.ManageGuild),
      user: { id: KEEPER_DISCORD_ID },
    },
    data: {
      type: ApplicationCommandType.ChatInput,
      name: SETUP_COMMAND_NAME,
      options: [
        {
          type: ApplicationCommandOptionType.Channel,
          name: SETUP_OPTION_NOTIFY_CHANNEL,
          value: '900000000000000022',
        },
      ],
    },
  });
  const signature = await crypto.subtle.sign(
    'Ed25519',
    keys.privateKey,
    new TextEncoder().encode(timestamp + body),
  );
  const request = new Request('https://bot.example/interactions', {
    method: 'POST',
    headers: {
      'X-Signature-Timestamp': timestamp,
      'X-Signature-Ed25519': Buffer.from(signature).toString('hex'),
    },
    body,
  });
  const response = await runBotAt(now, () =>
    worker.fetch(
      // Cloudflare が付ける接続の情報（cf）は、Node の Request には無い
      request as Parameters<typeof worker.fetch>[0],
      {
        ...env,
        DISCORD_PUBLIC_KEY: Buffer.from(publicKey).toString('hex'),
      },
    ),
  );
  return response.text();
};

describe.sequential('Discord の通知の送信', () => {
  test(
    'ログインやサーバーの設定をしただけの人には DM を送らず、送るときに受け取る設定の人にだけ送る',
    {
      meta: {
        ledger: {
          caseId: 'discord-dm-opt-in',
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
          const startAt = fixture.session.timeBlock?.startAt;
          if (isNil(startAt)) throw new Error('確定した日程がありません');
          const start = Date.parse(startAt);
          const dayBefore = new Date(start - 23 * HOUR_MS);
          const hourBefore = new Date(start - HALF_HOUR_MS);
          const { client } = fixture.actors['keeper-only'];
          const answer = async (isEnabled: boolean) => {
            const { error } = await client.rpc('set_current_user_discord_dm', {
              p_enabled: isEnabled,
            });
            expect(error).toBeNull();
          };

          await withBot(fixture, dayBefore, false, async (network, admin) => {
            try {
              expect(await loginWithDiscord(fixture)).toContain(
                '"isNewUser":false,"nickname":',
              );
              expect(await setUpGuild(network.env, dayBefore)).toContain(
                '設定しました。',
              );
              const guild = await admin
                .from('discord_guilds')
                .select('configured_by_discord_id')
                .eq('guild_id', GUILD_ID)
                .single();
              expect(guild.data).toEqual({
                configured_by_discord_id: KEEPER_DISCORD_ID,
              });
              for (const user of await readFixtureUsers(fixture)) {
                expect(user).toMatchObject({
                  discord_dm_enabled: false,
                  discord_dm_answered_at: null,
                });
              }
              await runScheduled(network.env, dayBefore);
              expect(network.takeDelivered()).toEqual([]);

              await answer(true);
              await runScheduled(network.env, dayBefore);
              expect(network.takeDelivered()).toEqual([KEEPER_DISCORD_ID]);

              // 前に受け取っていた人でも、送るときにオフなら次のお知らせは送らない
              await answer(false);
              await runScheduled(network.env, hourBefore);
              expect(network.takeDelivered()).toEqual([]);

              await answer(true);
              await runScheduled(network.env, hourBefore);
              expect(network.takeDelivered()).toEqual([KEEPER_DISCORD_ID]);
            } finally {
              const removed = await admin
                .from('discord_guilds')
                .delete()
                .eq('guild_id', GUILD_ID);
              expect(removed.error).toBeNull();
            }
          });
          completeIntegrationCheck(evidence, RUN, 'authorization');
        },
        { session: { scheduleConfirmed: true } },
      );
    },
  );

  test(
    '前日の知らせだけをオフにした人には、前日の DM を送らず、1時間前の DM は送る',
    {
      meta: {
        ledger: {
          caseId: 'discord-dm-kind-opt-out',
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
          const startAt = fixture.session.timeBlock?.startAt;
          if (isNil(startAt)) throw new Error('確定した日程がありません');
          const start = Date.parse(startAt);
          const dayBefore = new Date(start - 23 * HOUR_MS);
          const hourBefore = new Date(start - HALF_HOUR_MS);
          const { client, identity } = fixture.actors['keeper-only'];

          await withBot(fixture, dayBefore, true, async (network, admin) => {
            try {
              const optedOut = await client
                .from('notification_opt_outs')
                .insert({
                  user_id: identity.appUserId,
                  channel: 'DISCORD_DM',
                  kind: 'SESSION_DAY_BEFORE',
                });
              expect(optedOut.error).toBeNull();

              await runScheduled(network.env, dayBefore);
              expect(network.takeDelivered()).toEqual([PLAYER_DISCORD_ID]);

              await runScheduled(network.env, hourBefore);
              expect(network.takeDelivered().sort()).toEqual(
                [KEEPER_DISCORD_ID, PLAYER_DISCORD_ID].sort(),
              );
            } finally {
              const removed = await admin
                .from('notification_opt_outs')
                .delete()
                .eq('user_id', identity.appUserId);
              expect(removed.error).toBeNull();
            }
          });
          completeIntegrationCheck(evidence, RUN, 'authorization');
        },
        { session: { scheduleConfirmed: true } },
      );
    },
  );

  test(
    'Discord を連携していない人には、受け取る設定が残っていても DM を送らない',
    {
      meta: {
        ledger: {
          caseId: 'discord-dm-unlinked',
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
          const startAt = fixture.session.timeBlock?.startAt;
          if (isNil(startAt)) throw new Error('確定した日程がありません');
          const now = new Date(Date.parse(startAt) - HALF_HOUR_MS);
          await withBot(fixture, now, true, async (network, admin) => {
            const unlinked = await admin
              .from('users')
              .update({ discord_account_id: null })
              .eq(
                'user_id',
                fixture.actors['confirmed-player'].identity.appUserId,
              );
            expect(unlinked.error).toBeNull();

            await runScheduled(network.env, now);
            expect(network.takeDelivered()).toEqual([KEEPER_DISCORD_ID]);
          });
          completeIntegrationCheck(evidence, RUN, 'authorization');
        },
        { session: { scheduleConfirmed: true } },
      );
    },
  );

  test(
    '通知の対象と内容を決める情報を1つでも取得できないと、DM を送らない',
    {
      meta: {
        ledger: {
          caseId: 'discord-notification-prerequisite',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      // 日本時間 20 時台に、スケジュールを出していない人へ提出のリマインドを送る
      const now = new Date('2026-12-24T11:05:00Z');
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'keeper-only' }],
        async (fixture, evidence) => {
          await withBot(fixture, now, true, async (network, admin) => {
            const { actors, session } = fixture;
            // プレイヤーだけが提出済み。提出状況を確認できないと、未提出に見えてしまう
            const submitted = await admin
              .from('session_availability_time_blocks')
              .insert({
                availability_time_block_id: ulid(),
                session_id: session.sessionId,
                user_id: actors['confirmed-player'].identity.appUserId,
                start_at: '2026-12-26T11:00:00Z',
                end_at: '2026-12-26T14:00:00Z',
              });
            expect(submitted.error).toBeNull();

            for (const table of [
              'game_sessions',
              'session_participants',
              'session_availability_time_blocks',
              'users',
              'discord_notification_log',
            ]) {
              await network.withFault(
                ({ service, method, path }) =>
                  service === 'db' &&
                  method === 'GET' &&
                  path.startsWith(`/${table}?`)
                    ? 'fail'
                    : null,
                () => runScheduled(network.env, now),
              );
              expect(network.takeDelivered(), table).toEqual([]);
            }

            // すべて取得できれば、未提出の人にだけ送る
            await runScheduled(network.env, now);
            expect(network.takeDelivered()).toEqual([KEEPER_DISCORD_ID]);
          });
          completeIntegrationCheck(evidence, RUN, 'validation');
        },
      );
    },
  );

  test(
    '送信したあとに記録を保存できなくても、次の実行で同じ通知を送らない',
    {
      meta: {
        ledger: {
          caseId: 'discord-delivery-record',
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
          const startAt = fixture.session.timeBlock?.startAt;
          if (isNil(startAt)) throw new Error('確定した日程がありません');
          const now = new Date(Date.parse(startAt) - HALF_HOUR_MS);
          await withBot(fixture, now, true, async (network, admin) => {
            await network.withFault(
              ({ service, method, path }) =>
                service === 'db' &&
                method !== 'GET' &&
                method !== 'POST' &&
                path.startsWith('/discord_notification_log')
                  ? 'fail'
                  : null,
              () => runScheduled(network.env, now),
            );
            expect(network.takeDelivered()).toEqual([
              KEEPER_DISCORD_ID,
              PLAYER_DISCORD_ID,
            ]);
            const recorded = await admin
              .from('discord_notification_log')
              .select('is_delivered')
              .like(
                'notification_key',
                `%${fixture.actors['keeper-only'].identity.appUserId}%`,
              );
            expect(recorded.data).toEqual([{ is_delivered: false }]);

            await runScheduled(network.env, now);
            expect(network.takeDelivered()).toEqual([]);
          });
          completeIntegrationCheck(evidence, RUN, 'persist');
        },
        { session: { scheduleConfirmed: true } },
      );
    },
  );
});
