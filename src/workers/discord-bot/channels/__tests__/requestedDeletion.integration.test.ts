import { InteractionType } from 'discord-api-types/v10';
import { isNil } from 'ramda';
import { describe, expect, type TestContext, test, vi } from 'vitest';

import worker, { SessionChannelsService } from '../../index';
import { routeInteraction } from '../../interactions';
import {
  CHANNEL_MAINTENANCE_CRON,
  REQUESTED_DELETION_CRON,
} from '../../schedules';

import { waitUntil } from 'cloudflare:workers';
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

import type { APIInteraction } from 'discord-api-types/v10';
import type { IntegrationAttemptMeta } from '../../../../../scripts/e2e/integrationSchema';

vi.mock('cloudflare:workers', () => ({
  waitUntil: vi.fn(),
  WorkerEntrypoint: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));

const DELETE =
  'function:src/workers/discord-bot/index.ts#SessionChannelsService/startRequestedDeletion';
const SCHEDULED = 'function:src/workers/discord-bot/index.ts#default/scheduled';
const GUILD = '900000000000000001';
const KEEPER_DISCORD_ID = '900000000000000002';
const PLAYER_DISCORD_ID = '900000000000000003';
const DISCORD_CHANNELS = 'https://discord.com/api/v10';
const EXECUTION_CONTEXT = {
  waitUntil: () => {},
  passThroughOnException: () => {},
  props: {},
};
const TWO_MINUTES_MS = 2 * 60 * 1000;
const NOT_MANAGER = {
  content: 'チャンネルを削除できるのはセッションの主催者だけです。',
  components: [],
};

/** 専用 DB のセッションと、偽の Discord のサーバーを用意し、チャンネルを作るところから始める */
const withSessionChannels = (
  context: TestContext,
  operation: (
    tools: Awaited<ReturnType<typeof prepare>>,
    evidence: IntegrationAttemptMeta,
  ) => Promise<void>,
) =>
  withNotificationIntegrationFixture(
    context,
    [{ role: 'operator', actor: 'keeper-only' }],
    async ({ actors, session }, evidence) => {
      const tools = await prepare({
        sessionId: session.sessionId,
        keeperId: actors['keeper-only'].identity.appUserId,
        playerId: actors['confirmed-player'].identity.appUserId,
      });
      try {
        await operation(tools, evidence);
      } finally {
        tools.network.restore();
        // 作成の記録は、サーバーの行と一緒に消える
        const removed = await tools.admin
          .from('discord_guilds')
          .delete()
          .eq('guild_id', GUILD);
        expect(removed.error).toBeNull();
      }
    },
  );

const prepare = async (ids: {
  sessionId: string;
  keeperId: string;
  playerId: string;
}) => {
  const { sessionId, keeperId } = ids;
  const admin = createIntegrationAdminClient();
  const now = new Date();
  const others = [
    { id: toSnowflake(now, 1000), name: '雑談', parent_id: null },
  ];
  const network = installDiscordBotNetwork({
    existingChannels: others,
    guildOwnerDiscordId: KEEPER_DISCORD_ID,
    now,
  });
  const service = new SessionChannelsService(EXECUTION_CONTEXT, network.env);
  for (const { error } of [
    await admin
      .from('users')
      .update({ discord_account_id: KEEPER_DISCORD_ID })
      .eq('user_id', keeperId),
    await admin
      .from('users')
      .update({ discord_account_id: PLAYER_DISCORD_ID })
      .eq('user_id', ids.playerId),
    await admin.from('discord_guilds').insert({
      guild_id: GUILD,
      configured_by_discord_id: KEEPER_DISCORD_ID,
    }),
  ]) {
    expect(error).toBeNull();
  }
  const readRecords = async () => {
    const { data, error } = await admin
      .from('session_discord_channels')
      .select(
        'category_id, channels, deletion_requested_at, deletion_failed_at',
      )
      .eq('session_id', sessionId);
    expect(error).toBeNull();
    return data ?? [];
  };
  return {
    ...ids,
    admin,
    network,
    /** Bot が作る前からあるチャンネル */
    others,
    readRecords,
    create: () =>
      runBotAt(now, () =>
        service.createSessionChannels({
          sessionId,
          guildId: GUILD,
          templateId: 'simple',
          appUserId: keeperId,
        }),
      ),
    /** 記録に依頼を書く。Bot はまだ呼ばない */
    request: async () => {
      const [record] = await readRecords();
      const { error } = await admin.rpc('write_session_channel_deletion', {
        p_session_id: sessionId,
        p_user_id: keeperId,
        p_category_id: record?.category_id ?? '',
      });
      expect(error).toBeNull();
    },
    /** アプリが依頼のあとに呼ぶ口。裏で続く処理が終わるまで待つ */
    start: async () => {
      await service.startRequestedDeletion(sessionId);
      await vi.mocked(waitUntil).mock.lastCall?.[0];
    },
    /** 2分後の定期処理 */
    runCron: (cron: string) => {
      const later = new Date(now.getTime() + TWO_MINUTES_MS);
      return runBotAt(later, () =>
        worker.scheduled(
          { cron, scheduledTime: later.getTime(), noRetry: () => {} },
          network.env,
        ),
      );
    },
    /** 利用者が Discord で自分で足す */
    addByHand: async (name: string, parentId: string | null) => {
      const response = await fetch(
        `${DISCORD_CHANNELS}/guilds/${GUILD}/channels`,
        {
          method: 'POST',
          body: JSON.stringify({ name, parent_id: parentId }),
        },
      );
      const { id }: { id: string } = await response.json();
      return { id, name, parent_id: parentId };
    },
    /** Discord で手ですべて消す。前からあるものは残す */
    deleteAllByHand: async () => {
      for (const { id } of network.channels()) {
        if (others.some((other) => other.id === id)) continue;
        await fetch(`${DISCORD_CHANNELS}/channels/${id}`, { method: 'DELETE' });
      }
    },
  };
};

describe.sequential('頼まれた Discord のチャンネルの削除', () => {
  test(
    '頼まれたセッションのチャンネルだけを消し、途中で失敗しても続きから消して、手で消したあとと同じく作り直せる',
    {
      meta: {
        ledger: {
          caseId: 'discord-channel-requested-deletion',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessionChannels(
        context,
        async (
          {
            network,
            others,
            readRecords,
            create,
            request,
            start,
            addByHand,
            deleteAllByHand,
          },
          evidence,
        ) => {
          expect((await create()).success).toBe(true);
          const [initial] = await readRecords();
          const added = await addByHand(
            '自分で足した部屋',
            initial?.category_id ?? null,
          );
          const kept = [...others, added];
          const created = network.channels();
          expect(created.length).toBeGreaterThan(kept.length + 2);

          // 頼まれていないときと、依頼を読めないときは、何も消さない
          await start();
          await request();
          const [requested] = await readRecords();
          await network.withFault(
            ({ service, method }) =>
              service === 'db' && method === 'GET' ? 'fail' : null,
            start,
          );
          expect(network.channels()).toEqual(created);
          expect(await readRecords()).toEqual([requested]);
          completeIntegrationCheck(evidence, DELETE, 'validation');

          // 最初の1つだけ消せても、残りと依頼が記録に残り、次に続きを消せる
          let deletions = 0;
          await network.withFault(({ service, method }) => {
            if (service !== 'discord' || method !== 'DELETE') return null;
            deletions += 1;
            return deletions === 1 ? null : 'fail';
          }, start);
          expect(network.channels()).toHaveLength(created.length - 1);
          expect(await readRecords()).toEqual([
            {
              category_id: initial?.category_id,
              channels: Array.isArray(initial?.channels)
                ? initial.channels.slice(1)
                : null,
              deletion_requested_at: requested?.deletion_requested_at,
              deletion_failed_at: null,
            },
          ]);
          await start();
          expect(network.channels()).toEqual(kept);
          expect(await readRecords()).toEqual([]);
          completeIntegrationCheck(evidence, DELETE, 'atomicity');

          // 消し終えたあとに作り直したチャンネルは、頼まれるまで消さない
          expect((await create()).success).toBe(true);
          await start();
          expect(network.channels()).toHaveLength(created.length);

          // Discord で手ですべて消したあとは、頼まなくても作り直せる
          await deleteAllByHand();
          expect((await create()).success).toBe(true);
          await request();
          await start();
          expect(network.channels()).toEqual(others);
          expect(await readRecords()).toEqual([]);
          completeIntegrationCheck(evidence, DELETE, 'persist');
        },
      );
    },
  );

  test(
    '主催者でない人のコマンドでは消えず、頼まれた削除は、Bot を呼び出せなくても1回に収まらなくても、定期の処理が終わらせる',
    {
      meta: {
        ledger: {
          caseId: 'discord-channel-deletion-follow-up',
          variant: 'keeper-only',
          binding: 'main',
        },
      },
    },
    async (context) => {
      await withSessionChannels(
        context,
        async (
          {
            sessionId,
            keeperId,
            admin,
            network,
            others,
            readRecords,
            create,
            request,
            runCron,
            addByHand,
            deleteAllByHand,
          },
          evidence,
        ) => {
          const interact = async (
            discordUserId: string,
            interaction: Pick<APIInteraction, 'type'> & { data: object },
          ) => {
            await routeInteraction(
              {
                ...interaction,
                token: 'token-1',
                guild_id: GUILD,
                member: { user: { id: discordUserId }, permissions: '0' },
              } as unknown as APIInteraction,
              network.env,
            );
            await vi.mocked(waitUntil).mock.lastCall?.[0];
            return network.takeReplies();
          };
          const runCommand = (discordUserId: string) =>
            interact(discordUserId, {
              type: InteractionType.ApplicationCommand,
              data: {
                name: 'channels-delete',
                type: 1,
                options: [{ name: 'session', type: 3, value: sessionId }],
              },
            });
          /** GM を外すか、戻す。GM は参加者の種別とセッションの両方に記録される */
          const setKeeper = async (isKeeper: boolean) => {
            const participant = await admin
              .from('session_participants')
              .update({ participant_type: isKeeper ? 'KEEPER' : 'SPECTATOR' })
              .eq('session_id', sessionId)
              .eq('user_id', keeperId);
            expect(participant.error).toBeNull();
            await updateSession({ keeper_id: isKeeper ? keeperId : null });
          };
          const updateSession = async (patch: {
            session_name?: string;
            session_phase?: 'CANCELLED';
            keeper_id?: string | null;
          }) => {
            const { error } = await admin
              .from('game_sessions')
              .update(patch)
              .eq('game_session_id', sessionId);
            expect(error).toBeNull();
          };
          /** 定期の同期が、チャンネルの名前か権限を変えようとした回数 */
          const countSyncs = async () => {
            let count = 0;
            await network.withFault(
              ({ service, method, path }) => {
                const isChange =
                  service === 'discord' &&
                  method !== 'GET' &&
                  path.startsWith('/channels/');
                if (isChange) count += 1;
                return isChange ? 'fail' : null;
              },
              () => runCron(CHANNEL_MAINTENANCE_CRON),
            );
            return count;
          };

          expect((await create()).success).toBe(true);
          const created = network.channels();
          const records = await readRecords();

          // 主催者でない人には、確認を出さない
          expect(await runCommand(PLAYER_DISCORD_ID)).toEqual([NOT_MANAGER]);

          // 確認を開いたあとに主催者でなくなった人が押しても、頼まれた扱いにならない
          const [confirmation] = await runCommand(KEEPER_DISCORD_ID);
          const confirm = confirmation?.components[0]?.components.find(
            ({ label }) => label === '削除する',
          );
          expect(confirm).toBeDefined();
          await setKeeper(false);
          expect(
            await interact(KEEPER_DISCORD_ID, {
              type: InteractionType.MessageComponent,
              data: { component_type: 2, custom_id: confirm?.custom_id },
            }),
          ).toEqual([NOT_MANAGER]);
          await setKeeper(true);
          expect(network.channels()).toEqual(created);
          expect(await readRecords()).toEqual(records);

          // 1回では消しきれない数にして頼む。Bot は呼び出さない
          const [record] = records;
          const template = Array.isArray(record?.channels)
            ? record.channels[0]
            : null;
          if (isNil(record) || typeof template !== 'object')
            throw new Error('作成の記録が無い');
          const more = [];
          for (let index = 0; index < 40; index += 1) {
            const channel = await addByHand(`部屋${index}`, record.category_id);
            more.push({ ...template, channel_id: channel.id });
          }
          const extended = await admin
            .from('session_discord_channels')
            .update({ channels: more })
            .eq('session_id', sessionId);
          expect(extended.error).toBeNull();

          // 頼まれると、セッションの名前が変わっても、定期の同期は何も変えない
          await updateSession({ session_name: '名前を変えた卓' });
          expect(await countSyncs()).toBeGreaterThan(0);
          await request();
          expect(await countSyncs()).toBe(0);

          const before = network.channels().length;
          await runCron(REQUESTED_DELETION_CRON);
          const between = network.channels().length;
          expect(between).toBeLessThan(before);
          expect(await readRecords()).toHaveLength(1);
          await runCron(REQUESTED_DELETION_CRON);
          expect(await readRecords()).toEqual([]);
          const names = network.channels().map(({ name }) => name);
          expect(names.filter((name) => name.startsWith('部屋'))).toEqual([]);
          expect(network.channels().map(({ id }) => id)).not.toContain(
            record.category_id,
          );

          // 手ですべて消したあとに中止すると、定期の処理が記録を片付ける
          await deleteAllByHand();
          expect((await create()).success).toBe(true);
          await deleteAllByHand();
          await updateSession({ session_phase: 'CANCELLED' });
          expect(await readRecords()).toHaveLength(1);
          await runCron(CHANNEL_MAINTENANCE_CRON);
          expect(await readRecords()).toEqual([]);
          expect(network.channels()).toEqual(others);
          completeIntegrationCheck(evidence, SCHEDULED, 'persist');
        },
      );
    },
  );
});
