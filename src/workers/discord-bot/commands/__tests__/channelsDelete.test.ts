import {
  type APIInteraction,
  ApplicationCommandOptionType,
  ApplicationCommandType,
  ButtonStyle,
  ComponentType,
  InteractionResponseType,
  InteractionType,
  MessageFlags,
} from 'discord-api-types/v10';
import { isNil } from 'ramda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  env,
  failDeletionOf,
  installFakeBotWorld,
  type Row,
  SUBREQUEST_LIMIT,
} from '../../__tests__/fakeBotWorld';
import { log } from '../../__tests__/recordedLogger';
import { slotsOf, storedChannel } from '../../channels/__tests__/storedChannel';
import { routeInteraction } from '../../interactions';
import { COMMAND_DEFINITIONS } from '../definitions';

import { waitUntil } from 'cloudflare:workers';

vi.mock('@/lib/logger', async () => {
  const { recordedLogger } = await import('../../__tests__/recordedLogger');
  return recordedLogger;
});
vi.mock('cloudflare:workers', () => ({ waitUntil: vi.fn() }));
// 絞り込みの条件まで確かめるため、本物のクライアントを使う。通信は偽の世界がすべて受ける
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

const RECORDS = 'session_discord_channels';
const SESSION = '01J00000000000000000000001';
const GM = '01J00000000000000000000002';
const PLAYER = '01J00000000000000000000003';
const GUILD = '100000000000000001';
const OTHER_GUILD = '100000000000000002';
const CATEGORY = '500000000000000001';
const GM_DISCORD = '300000000000000001';
const PLAYER_DISCORD = '300000000000000002';
const UNLINKED_DISCORD = '300000000000000003';

const CONFIRM_ID = `channels-delete:confirm:${SESSION}:${CATEGORY}`;
const CANCEL_ID = 'channels-delete:cancel';
const REMAINING_ID = `channels-delete:remaining:${SESSION}`;
const NOT_MANAGER = 'チャンネルを削除できるのはセッションの主催者だけです。';
const NOT_CREATED = 'このサーバーに、このセッションのチャンネルはありません。';
const DELETING = 'チャンネルを削除しています。';
const DELETED =
  'チャンネルを削除しました。/channels を実行すると作り直せます。';
const NOT_STARTED =
  'サーバーと通信できませんでした。チャンネルの削除は始まっていません。';
const PERMISSION = 'Bot の「チャンネルの管理」の権限を確かめてください。';

/** ボタンの無い返信。前の返信のボタンも消す */
const plain = (content: string) => ({ content, components: [] });
const withButton = (content: string, button: Row) => ({
  content,
  components: [
    {
      type: ComponentType.ActionRow,
      components: [{ type: ComponentType.Button, ...button }],
    },
  ],
});
const deleting = withButton(DELETING, {
  style: ButtonStyle.Link,
  label: 'セッション詳細を開く',
  url: `https://app.example.test/sessions/${SESSION}`,
});
const NOT_LINKED = withButton(
  'シナプレ管理くんのアカウントと連携していません。',
  {
    style: ButtonStyle.Link,
    label: 'アプリ設定を開く',
    url: 'https://app.example.test/settings#discord',
  },
);
const stopped = (target: string) =>
  withButton(`${target}を削除できませんでした。${PERMISSION}`, {
    style: ButtonStyle.Secondary,
    label: '残りを削除',
    custom_id: REMAINING_ID,
  });

const pending: Promise<unknown>[] = [];

const recordRow = (channelCount: number, overrides: Row = {}): Row => ({
  session_id: SESSION,
  guild_id: GUILD,
  category_id: CATEGORY,
  category_name: '深海の図書館',
  channels: Array.from({ length: channelCount }, (_, index) =>
    storedChannel(`ch${index + 1}`),
  ),
  synced_members: { keepers: [], slots: slotsOf({}) },
  is_ready: true,
  delete_after: null,
  created_at: '2026-12-01T00:00:00Z',
  deletion_requested_at: null,
  deletion_failed_at: null,
  ...overrides,
});

const sessionRow = (record: Row | null, overrides: Row = {}): Row => ({
  game_session_id: SESSION,
  session_name: '深海の図書館',
  session_phase: 'RECRUITING',
  schedule_date: null,
  manager_ids: [GM],
  session_discord_channels: record,
  ...overrides,
});

const install = (options: {
  record?: Row | null;
  sessions?: Row[];
  session?: Row;
}) => {
  const record = options.record === undefined ? recordRow(9) : options.record;
  const sessions = options.sessions ?? [sessionRow(record, options.session)];
  const channels = Array.isArray(record?.channels) ? record.channels : [];
  const world = installFakeBotWorld({
    tables: {
      [RECORDS]: isNil(record) ? [] : [record],
      game_sessions: sessions,
      users: [
        { user_id: GM, discord_account_id: GM_DISCORD },
        { user_id: PLAYER, discord_account_id: PLAYER_DISCORD },
      ],
    },
    guilds: {
      [GUILD]: [
        { id: CATEGORY, name: '深海の図書館', parent_id: null },
        ...channels.map(({ channel_id: id }) => ({
          id,
          name: id,
          parent_id: CATEGORY,
        })),
      ],
    },
    functions: {
      // 規則は統合テスト（sessionChannelDeletion.integration.test.ts）が本物の関数で確かめる
      write_session_channel_deletion: (args) => {
        const managers = sessions[0]?.manager_ids;
        const current = world.rows(RECORDS)[0];
        if (!Array.isArray(managers) || !managers.includes(args.p_user_id)) {
          return '42501';
        }
        if (isNil(current)) return 'PT404';
        if (current.category_id !== args.p_category_id) return 'PT409';
        current.deletion_requested_at = new Date().toISOString();
        return null;
      },
    },
  });
  return world;
};

const from = (discordUserId: string, guildId = GUILD) => ({
  token: 'token-1',
  guild_id: guildId,
  member: { user: { id: discordUserId }, permissions: '0' },
});

const send = async (interaction: Row) => {
  const response = await routeInteraction(
    interaction as unknown as APIInteraction,
    env,
  );
  await Promise.all(pending);
  return response;
};

const typed = (value: string, focused = false) => ({
  name: 'channels-delete',
  type: ApplicationCommandType.ChatInput,
  options: [
    {
      name: 'session',
      type: ApplicationCommandOptionType.String,
      value,
      ...(focused ? { focused } : {}),
    },
  ],
});

const choose = (discordUserId: string, query = '') =>
  send({
    type: InteractionType.ApplicationCommandAutocomplete,
    ...from(discordUserId),
    data: typed(query, true),
  });

const runCommand = (discordUserId = GM_DISCORD, guildId = GUILD) =>
  send({
    type: InteractionType.ApplicationCommand,
    ...from(discordUserId, guildId),
    data: typed(SESSION),
  });

const press = (customId: string, discordUserId = GM_DISCORD) =>
  send({
    type: InteractionType.MessageComponent,
    ...from(discordUserId),
    data: { component_type: ComponentType.Button, custom_id: customId },
  });

beforeEach(() => {
  log.mockClear();
  pending.length = 0;
  vi.mocked(waitUntil).mockImplementation((promise) => {
    pending.push(promise);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('/channels-delete の候補', () => {
  it(
    '主催していて、このサーバーに作成済みのチャンネルがあるセッションだけを、終了・中止したものも含めて出し、名前で絞り込む',
    { meta: { criteria: ['sessions.channel-delete.command.choices'] } },
    async () => {
      const candidate = (name: string, record: Row | null, overrides = {}) =>
        sessionRow(record, {
          game_session_id: name,
          session_name: name,
          ...overrides,
        });
      install({
        sessions: [
          candidate('中止した館', recordRow(1), {
            session_phase: 'CANCELLED',
            updated_at: '2026-12-01T00:00:00Z',
          }),
          candidate('深海の図書館', recordRow(1), {
            updated_at: '2026-12-03T00:00:00Z',
          }),
          candidate('星喰みの館', recordRow(1), {
            session_phase: 'COMPLETED',
            updated_at: '2026-12-02T00:00:00Z',
          }),
          candidate('他人の館', recordRow(1), { manager_ids: [PLAYER] }),
          candidate('未作成の館', null),
          candidate('作成中の館', recordRow(1, { is_ready: false })),
          candidate(
            '別のサーバーの館',
            recordRow(1, { guild_id: OTHER_GUILD }),
          ),
        ],
      });
      const namesFor = async (query: string) => {
        const response = await choose(GM_DISCORD, query);
        return (
          'data' in response &&
          !isNil(response.data) &&
          'choices' in response.data &&
          response.data.choices?.map(({ name }) => name)
        );
      };
      expect(await namesFor('')).toEqual([
        '深海の図書館（日程未定）',
        '星喰みの館（日程未定）',
        '中止した館（日程未定）',
      ]);
      expect(await namesFor('星喰み')).toEqual(['星喰みの館（日程未定）']);
    },
  );

  it(
    '同じ名前でも見分けられるように、候補と確認に日本時間の日程を付ける。長い名前でも日程は切らない',
    { meta: { criteria: ['sessions.channel-delete.command.schedule'] } },
    async () => {
      const long = 'あ'.repeat(120);
      for (const [session_name, schedule_date, choice] of [
        [
          '深海の図書館',
          '2026-12-04T15:00:00+00:00',
          '深海の図書館（12月5日）',
        ],
        [
          '深海の図書館',
          '2025-12-05T12:00:00+00:00',
          '深海の図書館（2025年12月5日）',
        ],
        ['深海の図書館', null, '深海の図書館（日程未定）'],
        [long, '2026-12-04T15:00:00+00:00', `${'あ'.repeat(92)}…（12月5日）`],
      ] as const) {
        vi.setSystemTime('2026-12-31T14:59:59Z');
        const world = install({ session: { session_name, schedule_date } });
        expect(await choose(GM_DISCORD)).toMatchObject({
          data: { choices: [{ name: choice }] },
        });
        await runCommand();
        expect(world.replies).toEqual([
          expect.objectContaining({
            content: expect.stringContaining(
              `「${session_name}」${choice.slice(choice.lastIndexOf('（'))}の9個`,
            ),
          }),
        ]);
      }
    },
  );

  it('アカウントを連携していなければ、連携の案内を候補に出す', async () => {
    install({});
    expect(await choose(UNLINKED_DISCORD)).toMatchObject({
      data: { choices: [{ value: 'not-linked' }] },
    });
  });
});

describe('/channels-delete の確認', () => {
  it(
    'セッションの名前とチャンネルの数、2つのボタンを本人にだけ返し、「削除する」を押すまで何も消さない',
    { meta: { criteria: ['sessions.channel-delete.command.confirm'] } },
    async () => {
      const world = install({});
      expect(await runCommand()).toEqual({
        type: InteractionResponseType.DeferredChannelMessageWithSource,
        data: { flags: MessageFlags.Ephemeral },
      });
      expect(world.replies).toEqual([
        {
          content:
            '**「深海の図書館」（日程未定）の9個のチャンネルを削除しますか？**\n参加者の書き込みや画像もすべて消え、取り消せません。',
          components: [
            {
              type: ComponentType.ActionRow,
              components: [
                {
                  type: ComponentType.Button,
                  style: ButtonStyle.Secondary,
                  label: 'キャンセル',
                  custom_id: CANCEL_ID,
                },
                {
                  type: ComponentType.Button,
                  style: ButtonStyle.Danger,
                  label: '削除する',
                  custom_id: CONFIRM_ID,
                },
              ],
            },
          ],
        },
      ]);
      expect(world.channelIds(GUILD)).toHaveLength(10);
      expect(world.rows(RECORDS)).toEqual([recordRow(9)]);

      await press(CONFIRM_ID);
      expect(world.channelIds(GUILD)).toEqual([]);
    },
  );

  it('カテゴリだけが残っていれば、カテゴリを消すと示し、名前の記号は文字のまま出す', async () => {
    const world = install({
      record: recordRow(0),
      session: { session_name: '*深海*' },
    });
    await runCommand();
    expect(world.replies).toEqual([
      expect.objectContaining({
        content:
          '**「\\*深海\\*」（日程未定）のカテゴリを削除しますか？**\nこの操作は取り消せません。',
      }),
    ]);
  });

  it(
    '主催者でない人と、連携していない人には確認を出さない。「チャンネルの管理」権限の無い人にもコマンドは表示する',
    {
      meta: {
        criteria: [
          'sessions.channel-delete.access.command',
          'auth.providers.bot-unlinked',
        ],
      },
    },
    async () => {
      for (const [discordUserId, reply] of [
        [PLAYER_DISCORD, plain(NOT_MANAGER)],
        [UNLINKED_DISCORD, NOT_LINKED],
      ] as const) {
        const world = install({});
        expect(await runCommand(discordUserId)).toMatchObject({
          data: { flags: MessageFlags.Ephemeral },
        });
        expect(world.replies).toEqual([reply]);
      }
      const definition = COMMAND_DEFINITIONS.find(
        ({ name }) => name === 'channels-delete',
      );
      expect(definition).toBeDefined();
      expect(definition).not.toHaveProperty('default_member_permissions');
    },
  );

  it(
    'このサーバーにチャンネルが無いか、削除中なら、確認を出さずに理由を返す',
    { meta: { criteria: ['sessions.channel-delete.error.command-none'] } },
    async () => {
      for (const [record, reply] of [
        [null, plain(NOT_CREATED)],
        [recordRow(1, { is_ready: false }), plain(NOT_CREATED)],
        [recordRow(1, { guild_id: OTHER_GUILD }), plain(NOT_CREATED)],
        [
          recordRow(1, { deletion_requested_at: '2026-12-09T00:00:00Z' }),
          deleting,
        ],
      ] as const) {
        const world = install({ record });
        await runCommand();
        expect(world.replies).toEqual([reply]);
      }
    },
  );

  it(
    'DB を読めなければ、どこから頼んでも、通信できず削除が始まっていないことを知らせる',
    {
      meta: { criteria: ['sessions.channel-delete.error.command-unavailable'] },
    },
    async () => {
      for (const operate of [
        runCommand,
        () => press(CONFIRM_ID),
        () => press(REMAINING_ID),
      ]) {
        const world = install({});
        world.intercept(({ service }) =>
          service === 'db' ? Response.json({}, { status: 500 }) : null,
        );
        await operate();
        expect(world.replies).toEqual([plain(NOT_STARTED)]);
        expect(world.channelIds(GUILD)).toHaveLength(10);
      }
    },
  );
});

describe('/channels-delete の確認のボタン', () => {
  const updated = (data: Row) => ({
    type: InteractionResponseType.UpdateMessage,
    data,
  });

  it(
    '「キャンセル」を押すと、何も消さずに返信を書き換え、ボタンを消す',
    { meta: { criteria: ['sessions.channel-delete.command.cancel'] } },
    async () => {
      const world = install({});
      expect(await press(CANCEL_ID)).toEqual(
        updated(plain('チャンネルを削除しませんでした。')),
      );
      expect(world.channelIds(GUILD)).toHaveLength(10);
      expect(world.rows(RECORDS)).toEqual([recordRow(9)]);
    },
  );

  it(
    '「削除する」を押すと、ボタンを消して削除していることを示し、終わるか権限不足で止まると結果に書き換える',
    { meta: { criteria: ['sessions.channel-delete.command.result'] } },
    async () => {
      const cases: [ReturnType<typeof failDeletionOf>, Row[]][] = [
        [() => null, [plain(DELETED)]],
        [
          failDeletionOf(['ch1', 'ch2', 'ch3'], 403),
          [stopped('3個のチャンネル')],
        ],
        [failDeletionOf([CATEGORY], 403), [stopped('カテゴリ')]],
        // 1分ごとの処理が続けるので、「削除しています」のまま残す
        [failDeletionOf(['ch1'], 500), []],
      ];
      for (const [handler, replies] of cases) {
        const world = install({});
        world.intercept(handler);
        expect(await press(CONFIRM_ID)).toEqual(updated(deleting));
        expect(world.replies).toEqual(replies);
      }
    },
  );

  it(
    '残ったときの「残りを削除」は、押しただけでは消さずに残りの数で確認を出し直し、承認すると消す',
    { meta: { criteria: ['sessions.channel-delete.command.remaining'] } },
    async () => {
      const world = install({});
      world.intercept(failDeletionOf(['ch1', 'ch2', 'ch3'], 403));
      await press(CONFIRM_ID);
      world.intercept(() => null);
      expect(await press(REMAINING_ID)).toEqual({
        type: InteractionResponseType.DeferredMessageUpdate,
      });
      expect(world.channelIds(GUILD)).toHaveLength(4);
      expect(world.replies.at(-1)).toMatchObject({
        content: expect.stringContaining('の3個のチャンネルを削除しますか？'),
        components: [
          { components: [{ custom_id: CANCEL_ID }, { custom_id: CONFIRM_ID }] },
        ],
      });

      await press(CONFIRM_ID);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.replies.at(-1)).toEqual(plain(DELETED));
    },
  );

  it('「残りを削除」は、主催者でなくなった人には確認を出さず、作り直されていれば今のチャンネルの確認を出す', async () => {
    const denied = install({ session: { manager_ids: [PLAYER] } });
    await press(REMAINING_ID);
    expect(denied.replies).toEqual([plain(NOT_MANAGER)]);

    const recreated = install({
      record: recordRow(8, { category_id: '500000000000000002' }),
    });
    await press(REMAINING_ID);
    expect(recreated.replies).toEqual([
      expect.objectContaining({
        content: expect.stringContaining('の8個のチャンネルを削除しますか？'),
      }),
    ]);
    expect(recreated.channelIds(GUILD)).toHaveLength(9);
  });

  it('終了・中止したセッションでは、作り直せるとは書かない', async () => {
    for (const session_phase of ['COMPLETED', 'CANCELLED']) {
      const world = install({ session: { session_phase } });
      await press(CONFIRM_ID);
      expect(world.replies).toEqual([plain('チャンネルを削除しました。')]);
    }
  });

  it(
    '確認が出たあとに作り直されたチャンネルは消さない',
    { meta: { criteria: ['sessions.channel-delete.command.stale'] } },
    async () => {
      const recreated = recordRow(9, { category_id: '500000000000000002' });
      const world = install({ record: recreated });
      await press(CONFIRM_ID);
      expect(world.channelIds(GUILD)).toHaveLength(10);
      expect(world.rows(RECORDS)).toEqual([recreated]);
      expect(world.replies).toEqual([
        plain(
          'チャンネルが作り直されています。もう一度 /channels-delete を実行してください。',
        ),
      ]);
    },
  );

  it(
    '確認が出たあとに主催者でなくなった人が押しても消さない',
    { meta: { criteria: ['sessions.channel-delete.access.command-submit'] } },
    async () => {
      const world = install({ session: { manager_ids: [PLAYER] } });
      await press(CONFIRM_ID);
      expect(world.channelIds(GUILD)).toHaveLength(10);
      expect(world.rows(RECORDS)).toEqual([recordRow(9)]);
      expect(world.replies).toEqual([plain(NOT_MANAGER)]);
    },
  );

  it('先に頼まれた削除が動いていれば、重ねて消し始めない', async () => {
    const world = install({
      record: recordRow(9, { deletion_requested_at: '2026-12-09T00:00:00Z' }),
    });
    expect(await press(CONFIRM_ID)).toEqual(updated(deleting));
    expect(world.channelIds(GUILD)).toHaveLength(10);
    expect(world.replies).toEqual([]);
  });

  it('記録の形が読めなければ、権限を確かめるようには書かない', async () => {
    for (const operate of [() => press(CONFIRM_ID), runCommand]) {
      const world = install({ record: recordRow(0, { channels: '壊れた値' }) });
      await operate();
      expect(world.replies).toEqual([
        plain('チャンネルを削除できませんでした。'),
      ]);
    }
  });

  it('先に消し終えられていたら、チャンネルが無いことを返す', async () => {
    const world = install({ record: null });
    await press(CONFIRM_ID);
    expect(world.replies).toEqual([plain(NOT_CREATED)]);
  });

  it(
    '依頼の返事が届かなければ裏で1回だけ頼み直し、届けばそのまま消す',
    { meta: { criteria: ['sessions.channel-delete.command.unconfirmed'] } },
    async () => {
      const world = install({});
      let requests = 0;
      world.intercept(({ path }) => {
        if (!path.startsWith('rpc/')) return null;
        requests += 1;
        return requests === 1 ? Response.json({}, { status: 500 }) : null;
      });
      await press(CONFIRM_ID);
      expect(requests).toBe(2);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.replies).toEqual([plain(DELETED)]);
    },
  );

  it(
    '頼み直しても依頼を記録できなければ、何も消さずに、削除できたか確認できないことを知らせ、原因はログにだけ残す',
    { meta: { commonEvidence: ['bot-channel-deletion-request-failure'] } },
    async () => {
      const cause = 'connection to 10.0.0.5 failed';
      const world = install({});
      world.intercept(({ path }) =>
        path.startsWith('rpc/')
          ? Response.json({ code: 'XX000', message: cause }, { status: 500 })
          : null,
      );
      await press(CONFIRM_ID);
      expect(world.channelIds(GUILD)).toHaveLength(10);
      expect(world.replies).toEqual([
        plain('サーバーと通信できず、削除できたか確認できませんでした。'),
      ]);
      expect(log).toHaveBeenCalledTimes(2);
      expect(log).toHaveBeenLastCalledWith(expect.stringContaining(cause));
    },
  );

  it(
    '25個のチャンネルの削除と返信が、外部への呼び出しの上限に収まる',
    { meta: { criteria: ['sessions.channel-delete.limit.requests#command'] } },
    async () => {
      const world = install({ record: recordRow(25) });
      await press(CONFIRM_ID);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.replies).toEqual([plain(DELETED)]);
      expect(world.calls.length).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
    },
  );

  it('知らないボタンでは何もしない', async () => {
    const world = install({});
    for (const customId of ['other', 'channels-delete:confirm:broken']) {
      expect(await press(customId)).toMatchObject({
        type: InteractionResponseType.ChannelMessageWithSource,
      });
    }
    expect(world.calls).toEqual([]);
  });
});
