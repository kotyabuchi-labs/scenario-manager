import { describe, expect, test, vi } from 'vitest';

import worker, { SessionChannelsService } from '../../index';
import { CHANNEL_MAINTENANCE_CRON } from '../../schedules';

import {
  installDiscordBotNetwork,
  runBotAt,
} from '@/__tests__/helpers/discordBotNetwork';
import { completeIntegrationCheck } from '@/__tests__/helpers/integrationEvidence';
import {
  createIntegrationAdminClient,
  withNotificationIntegrationFixture,
} from '@/__tests__/helpers/integrationFixture';

/** 呼び出し元が切れても、Worker が終わりまで待つ処理 */
const background = vi.hoisted((): Promise<unknown>[] => []);

vi.mock('cloudflare:workers', () => ({
  waitUntil: (promise: Promise<unknown>) => background.push(promise),
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));

const CREATE =
  'function:src/workers/discord-bot/index.ts#SessionChannelsService/createSessionChannels';
const GUILD = '900000000000000001';
const KEEPER_DISCORD_ID = '900000000000000002';
/** 作成途中の記録を定期処理が片付け始めるまでの時間より長い */
const LATER_MS = 11 * 60 * 1000;
/** DB と何度もやり取りする作成が、そこまで進むのを待つ時間 */
const PROGRESS_TIMEOUT_MS = 15_000;

describe.sequential('呼び出し元が切れたときの Discord のチャンネル作成', () => {
  test(
    '返事を受け取る相手がいなくなっても最後まで作り、途中で打ち切られた分は定期処理が片付ける',
    {
      meta: {
        ledger: {
          caseId: 'discord-channel-create-survives',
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
          const later = new Date(now.getTime() + LATER_MS);
          const network = installDiscordBotNetwork({
            guildOwnerDiscordId: KEEPER_DISCORD_ID,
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
          const readRecords = async () => {
            const { data, error } = await admin
              .from('session_discord_channels')
              .select('is_ready, category_id')
              .eq('session_id', session.sessionId);
            expect(error).toBeNull();
            return data;
          };
          /** 作成を頼み、返事を待たずに離れる */
          const requestAndLeave = () => {
            service
              .createSessionChannels({
                sessionId: session.sessionId,
                guildId: GUILD,
                templateId: 'simple',
                appUserId: keeperId,
              })
              .catch(() => {});
          };
          try {
            for (const { error } of [
              await admin
                .from('users')
                .update({ discord_account_id: KEEPER_DISCORD_ID })
                .eq('user_id', keeperId),
              await admin.from('discord_guilds').insert({
                guild_id: GUILD,
                configured_by_discord_id: KEEPER_DISCORD_ID,
              }),
            ]) {
              expect(error).toBeNull();
            }

            await network.withFault(
              ({ service: target, method, body }) =>
                target === 'discord' &&
                method === 'POST' &&
                body.includes('parent_id')
                  ? 'cut-off'
                  : null,
              () =>
                runBotAt(now, async () => {
                  requestAndLeave();
                  await vi.waitFor(async () => {
                    expect(await readRecords()).toEqual([
                      {
                        is_ready: false,
                        category_id: network.channels()[0]?.id,
                      },
                    ]);
                  }, PROGRESS_TIMEOUT_MS);
                }),
            );
            expect(network.channels()).toHaveLength(1);
            await runBotAt(later, () =>
              worker.scheduled(
                {
                  cron: CHANNEL_MAINTENANCE_CRON,
                  scheduledTime: later.getTime(),
                  noRetry: () => {},
                },
                network.env,
              ),
            );
            expect(network.channels()).toEqual([]);
            expect(await readRecords()).toEqual([]);

            background.length = 0;
            await runBotAt(now, async () => {
              requestAndLeave();
              await vi.waitFor(
                () => expect(background).toHaveLength(1),
                PROGRESS_TIMEOUT_MS,
              );
              await background[0];
            });
            const created = network.channels();
            const category = created.find((c) => c.parent_id === null);
            expect(created.length).toBeGreaterThan(1);
            expect(await readRecords()).toEqual([
              { is_ready: true, category_id: category?.id },
            ]);
          } finally {
            network.restore();
            // 作成の記録は、サーバーの行と一緒に消える
            const removed = await admin
              .from('discord_guilds')
              .delete()
              .eq('guild_id', GUILD);
            expect(removed.error).toBeNull();
          }
          completeIntegrationCheck(evidence, CREATE, 'atomicity');
        },
      );
    },
  );
});
