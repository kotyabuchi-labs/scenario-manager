import { isNil } from 'ramda';
import { ulid } from 'ulid';
import { describe, expect, test, vi } from 'vitest';

import worker from '../../index';

import {
  installDiscordBotNetwork,
  runBotAt,
} from '@/__tests__/helpers/discordBotNetwork';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';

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

/** GM とプレイヤーが DM 通知を受け取る設定にし、Bot の通信を受けて操作する */
const withBot = async (
  { actors }: NotificationIntegrationFixture,
  now: Date,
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
      .update({ discord_account_id: discordId, discord_dm_enabled: true })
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

describe.sequential('Discord の通知の送信', () => {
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
          await withBot(fixture, now, async (network, admin) => {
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
          await withBot(fixture, now, async (network, admin) => {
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
