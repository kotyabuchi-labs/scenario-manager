import { isNil } from 'ramda';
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
import { toSnowflake } from '@/__tests__/helpers/snowflake';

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
const GUILD = '900000000000000001';
const KEEPER_DISCORD_ID = '900000000000000002';
const RECORDS = '/session_discord_channels';
/** 作成途中の記録を定期処理が片付け始めるまでの時間より長い */
const LATER_MS = 11 * 60 * 1000;

type Network = ReturnType<typeof installDiscordBotNetwork>;
type Fault = Parameters<Network['withFault']>[0];

const isCategoryCreation: Fault = ({ service, method, body }) =>
  service === 'discord' && method === 'POST' && !body.includes('parent_id')
    ? 'lose-response'
    : null;
const isChildCreation: Fault = ({ service, method, body }) =>
  service === 'discord' && method === 'POST' && body.includes('parent_id')
    ? 'fail'
    : null;
const isDeletion: Fault = ({ service, method }) =>
  service === 'discord' && method === 'DELETE' ? 'fail' : null;
const isCategoryRecord: Fault = ({ service, method, path, body }) =>
  service === 'db' &&
  method === 'PATCH' &&
  path.startsWith(RECORDS) &&
  body.includes('"category_id"')
    ? 'fail'
    : null;
const isCompletionRecord: Fault = ({ service, method, path, body }) =>
  service === 'db' &&
  method === 'PATCH' &&
  path.startsWith(RECORDS) &&
  body.includes('"is_ready":true')
    ? 'lose-response'
    : null;

/** 途中で失敗する形と、その場で片付けきれるか */
const FAILURES: { name: string; faults: Fault[]; isCleaned: boolean }[] = [
  {
    name: '中のチャンネルを作れない',
    faults: [isChildCreation],
    isCleaned: true,
  },
  {
    name: '中のチャンネルを作れず、カテゴリも消せない',
    faults: [isChildCreation, isDeletion],
    isCleaned: false,
  },
  {
    name: 'カテゴリの作成の応答が届かない',
    faults: [isCategoryCreation],
    isCleaned: false,
  },
  {
    name: '作ったカテゴリを記録できず、カテゴリも消せない',
    faults: [isCategoryRecord, isDeletion],
    isCleaned: false,
  },
  {
    name: '作成の完了の記録の応答が届かず、チャンネルも消せない',
    faults: [isCompletionRecord, isDeletion],
    isCleaned: false,
  },
];

describe.sequential('Discord のチャンネル作成の後片付け', () => {
  test(
    '作成に途中で失敗すると、その場で片付くか、定期処理が残りをすべて片付ける',
    {
      meta: {
        ledger: {
          caseId: 'discord-channel-recovery',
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
          const { data: named } = await admin
            .from('game_sessions')
            .select('session_name')
            .eq('game_session_id', session.sessionId)
            .single();
          // 同じ名前でも、中身のあるカテゴリはほかの人のもの。片付けの後も残る
          const othersCategoryId = toSnowflake(now, 1000);
          const others = [
            {
              id: othersCategoryId,
              name: `[日程調整中]${named?.session_name}`,
              parent_id: null,
            },
            {
              id: toSnowflake(now, 1001),
              name: '雑談',
              parent_id: othersCategoryId,
            },
          ];
          const network = installDiscordBotNetwork({
            existingChannels: others,
            guildOwnerDiscordId: KEEPER_DISCORD_ID,
            now,
          });
          const readRecords = async () => {
            const { data, error } = await admin
              .from('session_discord_channels')
              .select('is_ready')
              .eq('session_id', session.sessionId);
            expect(error).toBeNull();
            return data;
          };
          const executionContext = {
            waitUntil: () => {},
            passThroughOnException: () => {},
            props: {},
          };
          const service = new SessionChannelsService(
            executionContext,
            network.env,
          );
          const create = () =>
            runBotAt(now, () =>
              service.createSessionChannels({
                sessionId: session.sessionId,
                guildId: GUILD,
                templateId: 'simple',
                appUserId: keeperId,
              }),
            );
          const runMaintenance = () =>
            runBotAt(later, () =>
              worker.scheduled(
                {
                  cron: CHANNEL_MAINTENANCE_CRON,
                  scheduledTime: later.getTime(),
                  noRetry: () => {},
                },
                network.env,
              ),
            );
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

            for (const { name, faults, isCleaned } of FAILURES) {
              const result = await network.withFault((request) => {
                for (const fault of faults) {
                  const failure = fault(request);
                  if (!isNil(failure)) return failure;
                }
                return null;
              }, create);
              expect(result.success, name).toBe(false);
              expect(network.channels().length === others.length, name).toBe(
                isCleaned,
              );
              expect(await readRecords(), name).toEqual(
                isCleaned ? [] : [{ is_ready: false }],
              );

              await runMaintenance();
              expect(network.channels(), name).toEqual(others);
              expect(await readRecords(), name).toEqual([]);
            }

            // 片付いたあとは、同じセッションのチャンネルを作り直せる
            expect((await create()).success).toBe(true);
            expect(await readRecords()).toEqual([{ is_ready: true }]);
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
