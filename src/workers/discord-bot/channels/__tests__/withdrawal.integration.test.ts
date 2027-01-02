import { isNil } from 'ramda';
import { describe, expect, test, vi } from 'vitest';

import worker, { PushSender, SessionChannelsService } from '../../index';
import { HOUR_MS } from '../../notifications/constants';
import { CHANNEL_MAINTENANCE_CRON, EVERY_MINUTE_CRON } from '../../schedules';

import {
  installDiscordBotNetwork,
  PUSH_SERVICE,
  runBotAt,
} from '@/__tests__/helpers/discordBotNetwork';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';
import { createPushBrowser } from '@/__tests__/helpers/pushBrowser';
import { withdraw } from '@/__tests__/helpers/withdrawalIntegration';

/** この Worker 自身を呼ぶ口。その回の Bot の PushSender につなぐ */
const loopback = vi.hoisted(() => ({
  deliverNext: async (): Promise<void> => {},
}));
vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  exports: { PushSender: { deliverNext: () => loopback.deliverNext() } },
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));
vi.mock('@/lib/webPush/vapidPublicKey', async () => {
  const { testVapidKeys } = await import('@/__tests__/helpers/vapidKeys');
  return { VAPID_PUBLIC_KEY: testVapidKeys.publicKey };
});

const RUN = 'function:src/workers/discord-bot/index.ts#default/scheduled';
/** リマインダーの Cron（wrangler.jsonc の triggers.crons） */
const NOTIFICATION_CRON = '*/10 * * * *';
const EXECUTION_CONTEXT = {
  waitUntil: () => {},
  passThroughOnException: () => {},
  props: {},
};
const GUILD = '900000000000000011';
const KEEPER = '900000000000000012';
const PLAYER = '900000000000000013';
const KEEPER_BROWSER = `${PUSH_SERVICE}/withdrawal/keeper`;
const PLAYER_BROWSER = `${PUSH_SERVICE}/withdrawal/player`;

describe.sequential('退会した人への Discord の連絡と権限', () => {
  test(
    '参加者が退会すると、その人にだけ DM とプッシュ通知が届かなくなり、チャンネルを見る権限が外れる',
    {
      meta: {
        ledger: {
          caseId: 'settings-withdrawal-discord-stops',
          variant: 'confirmed-player',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withNotificationIntegrationFixture(
        context,
        [{ role: 'operator', actor: 'confirmed-player' }],
        async ({ actors, session }, evidence) => {
          const { sessionId, timeBlock } = session;
          if (isNil(timeBlock)) throw new Error('確定した日程がありません');
          const start = Date.parse(timeBlock.startAt);
          const dayBefore = new Date(start - 23 * HOUR_MS);
          const hourBefore = new Date(start - HOUR_MS / 2);

          const admin = createIntegrationAdminClient();
          const keeperId = actors['keeper-only'].identity.appUserId;
          const playerId = actors['confirmed-player'].identity.appUserId;
          const userIds = [keeperId, playerId];
          const network = installDiscordBotNetwork({
            guildOwnerDiscordId: KEEPER,
            now: dayBefore,
          });
          loopback.deliverNext = () =>
            new PushSender(EXECUTION_CONTEXT, network.env).deliverNext();
          const runCron = (cron: string, now: Date) =>
            runBotAt(now, () =>
              worker.scheduled(
                { cron, scheduledTime: now.getTime(), noRetry: () => {} },
                network.env,
              ),
            );
          /** リマインダーを送り、DM とプッシュ通知が届いた相手を返す */
          const remind = async (now: Date) => {
            await runCron(NOTIFICATION_CRON, now);
            await runCron(EVERY_MINUTE_CRON, now);
            return {
              dm: network.takeDelivered(),
              push: network
                .takePushed()
                .map(({ endpoint }) => endpoint)
                .toSorted(),
            };
          };
          /** チャンネルごとの、見る権限が付いている利用者 */
          const readViewers = () =>
            network.channels().map(({ name, permission_overwrites }) => ({
              name,
              viewers: [KEEPER, PLAYER].filter((id) =>
                permission_overwrites?.some((found) => found.id === id),
              ),
            }));

          try {
            for (const { error } of [
              await admin
                .from('users')
                .update({
                  discord_account_id: KEEPER,
                  discord_dm_enabled: true,
                })
                .eq('user_id', keeperId),
              await admin
                .from('users')
                .update({
                  discord_account_id: PLAYER,
                  discord_dm_enabled: true,
                })
                .eq('user_id', playerId),
              await admin.from('discord_guilds').insert({
                guild_id: GUILD,
                configured_by_discord_id: KEEPER,
              }),
              await admin.from('push_subscriptions').insert([
                {
                  user_id: keeperId,
                  endpoint: KEEPER_BROWSER,
                  ...createPushBrowser().keys,
                },
                {
                  user_id: playerId,
                  endpoint: PLAYER_BROWSER,
                  ...createPushBrowser().keys,
                },
              ]),
            ]) {
              expect(error).toBeNull();
            }
            const created = await runBotAt(dayBefore, () =>
              new SessionChannelsService(
                EXECUTION_CONTEXT,
                network.env,
              ).createSessionChannels({
                sessionId,
                guildId: GUILD,
                templateId: 'simple',
                appUserId: keeperId,
              }),
            );
            expect(created).toMatchObject({ success: true });

            expect(await remind(dayBefore)).toEqual({
              dm: [KEEPER, PLAYER],
              push: [KEEPER_BROWSER, PLAYER_BROWSER],
            });
            const before = readViewers();
            expect(
              before.filter(({ viewers }) => viewers.includes(PLAYER)),
            ).not.toEqual([]);

            expect(
              (await withdraw(actors['confirmed-player'])).error,
            ).toBeNull();
            await runCron(CHANNEL_MAINTENANCE_CRON, hourBefore);

            // 残る人の権限とチャンネルは変わらない
            expect(readViewers()).toEqual(
              before.map(({ name, viewers }) => ({
                name,
                viewers: viewers.filter((id) => id !== PLAYER),
              })),
            );
            // GM には、リマインダーのほかに、参加者が外れた知らせも届く
            expect(await remind(hourBefore)).toEqual({
              dm: [KEEPER],
              push: [KEEPER_BROWSER, KEEPER_BROWSER],
            });
          } finally {
            network.restore();
            // 残っていると、fixture は利用者を消せない。通知のキーには、宛先の利用者の ID が入る
            for (const { error } of [
              await admin.from('discord_guilds').delete().eq('guild_id', GUILD),
              await admin
                .from('push_deliveries')
                .delete()
                .in('user_id', userIds),
              await admin
                .from('push_subscriptions')
                .delete()
                .in('user_id', userIds),
              ...(await Promise.all(
                userIds.map((userId) =>
                  admin
                    .from('discord_notification_log')
                    .delete()
                    .like('notification_key', `%${userId}%`),
                ),
              )),
            ]) {
              expect(error).toBeNull();
            }
          }
          completeIntegrationCheck(evidence, RUN, 'authorization');
        },
        { session: { scheduleConfirmed: true } },
      );
    },
  );
});
