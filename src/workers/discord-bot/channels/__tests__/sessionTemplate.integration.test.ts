import { isNil } from 'ramda';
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

/** テキストチャンネル1つだけの構成 */
const only = (name: string) => [{ ...NEW_CHANNEL, name }];

describe.sequential('Discord のチャンネル作成で使う構成', () => {
  test(
    '選ばずに作るとセッションの構成、選んで作るとその構成になり、他人のテンプレートは指定できない',
    {
      meta: {
        ledger: {
          caseId: 'discord-channel-session-template',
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
          const { sessionId } = session;
          const keeperId = actors['keeper-only'].identity.appUserId;
          const creatorId = actors['creator-only'].identity.appUserId;
          const templateId = ulid();
          const now = new Date();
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
          /** GM が作る。作れたら、カテゴリの中のチャンネルの名前と記録を返し、次も作れるように記録を消す */
          const create = async (selected: string | null) => {
            const before = network.channels().length;
            const result = await runBotAt(now, () =>
              service.createSessionChannels({
                sessionId,
                guildId: GUILD,
                templateId: selected,
                appUserId: keeperId,
              }),
            );
            const { data, error } = await admin
              .from('session_discord_channels')
              .delete()
              .eq('session_id', sessionId)
              .select('template_id, template_name');
            expect(error).toBeNull();
            return {
              error: result.success ? null : result.error.code,
              names: network
                .channels()
                .slice(before)
                .flatMap(({ name, parent_id }) =>
                  isNil(parent_id) ? [] : [name],
                ),
              records: data,
            };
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
              await admin.from('discord_channel_templates').insert({
                template_id: templateId,
                owner_user_id: creatorId,
                name: '作成者の構成',
                channels: only('はじめの内容'),
              }),
            ]) {
              expect(error).toBeNull();
            }

            const standard = await create(null);
            expect(standard.names).toEqual(
              expect.arrayContaining(['共通情報', '観戦', '密談場所1']),
            );
            expect(standard.records).toEqual([
              { template_id: 'standard', template_name: '標準' },
            ]);

            // GM は、作成者のテンプレートを自分では指定できない
            const denied = {
              error: 'TEMPLATE_NOT_FOUND',
              names: [],
              records: [],
            };
            expect(await create(templateId)).toEqual(denied);

            const chosen = await actors['creator-only'].client.rpc(
              'set_session_channel_template',
              { p_session_id: sessionId, p_template: templateId },
            );
            expect(chosen.error).toBeNull();
            const linked = {
              error: null,
              records: [
                { template_id: templateId, template_name: '作成者の構成' },
              ],
            };
            expect(await create(null)).toEqual({
              ...linked,
              names: ['はじめの内容'],
            });
            expect(await create(templateId)).toEqual(denied);

            const edited = await admin
              .from('discord_channel_templates')
              .update({ channels: only('直した内容') })
              .eq('template_id', templateId);
            expect(edited.error).toBeNull();
            expect(await create(null)).toEqual({
              ...linked,
              names: ['直した内容'],
            });

            const explicit = await create('simple');
            expect(explicit.names).toContain('全体会議');
            expect(explicit.names).not.toContain('直した内容');
            expect(explicit.records).toEqual([
              { template_id: 'simple', template_name: 'シンプル' },
            ]);

            const preset = await actors['creator-only'].client.rpc(
              'set_session_channel_template',
              { p_session_id: sessionId, p_template: 'text_only' },
            );
            expect(preset.error).toBeNull();
            const textOnly = await create(null);
            expect(textOnly.records).toEqual([
              { template_id: 'text_only', template_name: 'テキストのみ' },
            ]);
          } finally {
            network.restore();
            // 作成の記録とセッションの構成は、サーバーとテンプレートの行と一緒に消える
            for (const { error } of [
              await admin.from('discord_guilds').delete().eq('guild_id', GUILD),
              await admin
                .from('discord_channel_templates')
                .delete()
                .eq('template_id', templateId),
              await admin
                .from('session_channel_templates')
                .delete()
                .eq('session_id', sessionId),
            ]) {
              expect(error).toBeNull();
            }
          }
          completeIntegrationCheck(evidence, CREATE, 'persist');
          completeIntegrationCheck(evidence, CREATE, 'authorization');
        },
      );
    },
  );
});
