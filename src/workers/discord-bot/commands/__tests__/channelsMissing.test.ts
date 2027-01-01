import { InteractionResponseType, MessageFlags } from 'discord-api-types/v10';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  env,
  installFakeBotWorld,
  type Row,
  SUBREQUEST_LIMIT,
} from '../../__tests__/fakeBotWorld';
import { runChannelMaintenance } from '../../channels/maintenance';
import { pressButton, runChannelsCommand } from './commandInteraction';
import { LARGEST_TEMPLATE } from './largestTemplate';

vi.mock('cloudflare:workers', () => ({ waitUntil: vi.fn() }));
// 絞り込みの条件まで確かめるため、本物のクライアントを使う。通信は偽の世界がすべて受ける
vi.mock('@supabase/postgrest-js', (importOriginal) => importOriginal());

const RECORDS = 'session_discord_channels';
const SESSION = '01J00000000000000000000001';
const GUILD = '100000000000000001';
const TEMPLATE = '01J00000000000000000000003';

type Person = {
  id: string;
  nickname: string;
  discordId: string | null;
  type?: 'KEEPER' | 'PLAYER' | 'SPECTATOR';
};
const GM = {
  id: '01J00000000000000000000002',
  nickname: 'GM',
  discordId: '300000000000000099',
};
const CO_GM = {
  id: '01J00000000000000000000004',
  nickname: '司書',
  discordId: '300000000000000098',
};
const MINATO: Person = {
  id: '01J00000000000000000000011',
  nickname: 'ミナト',
  discordId: '300000000000000011',
};
const SHIORI: Person = {
  id: '01J00000000000000000000012',
  nickname: 'しお_り',
  discordId: '300000000000000012',
  type: 'SPECTATOR',
};
const UNLINKED: Person = {
  id: '01J00000000000000000000013',
  nickname: '灯台守',
  discordId: null,
};

const install = (
  people: Person[],
  absent: (Person | typeof CO_GM)[] = [],
  session: Row = {},
) => {
  const absentUsers = new Set(
    absent.flatMap(({ discordId }) => discordId ?? []),
  );
  const world = installFakeBotWorld({
    tables: {
      [RECORDS]: [],
      game_sessions: [
        {
          game_session_id: SESSION,
          session_name: '深海の図書館',
          session_phase: 'RECRUITING',
          schedule_phase: 'CONFIRMED',
          schedule_date: '2026-12-05T11:00:00Z',
          manager_ids: [GM.id, CO_GM.id],
          created_by_id: GM.id,
          max_participant_count: 4,
          remaining_seat_count: 0,
          game_schedule_time_blocks: [],
          session_channel_templates: null,
          ...session,
        },
      ],
      session_participants: people.map(({ id, type = 'PLAYER' }) => ({
        session_id: SESSION,
        user_id: id,
        participant_status: 'CONFIRMED',
        participant_type: type,
        approved_at: '2026-11-01T00:00:00Z',
        created_at: '2026-11-01T00:00:00Z',
        session_player_slots: null,
      })),
      users: [GM, CO_GM, ...people].map(({ id, nickname, discordId }) => ({
        user_id: id,
        nickname,
        discord_account_id: discordId,
        discord_channel_templates: [
          { name: '自分の構成', channels: LARGEST_TEMPLATE },
        ],
      })),
    },
    guilds: { [GUILD]: [] },
    absentUsers,
  });
  return { ...world, absentUsers };
};
type World = ReturnType<typeof install>;

const INVOKER = { guildId: GUILD, discordUserId: GM.discordId };

const runChannels = (template?: string) =>
  runChannelsCommand(env, INVOKER, { session: SESSION, template });

const press = (world: World, label: string) =>
  pressButton(env, INVOKER, world.replies.at(-1), label);

const labelsOf = (reply: Row | undefined) =>
  JSON.stringify(reply?.components ?? []).match(/(?<="label":")[^"]+/g) ?? [];

/** そのあとに行った1回の処理が、外部を呼んだ回数 */
const countCalls = async (world: World, run: () => Promise<unknown>) => {
  const before = world.calls.length;
  await run();
  return world.calls.length - before;
};

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date('2026-11-20T03:00:00Z'),
  });
  // 参加を確かめる間隔を待たない
  vi.spyOn(globalThis, 'setTimeout').mockImplementation((run) => {
    run();
    return 0 as unknown as NodeJS.Timeout;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('/channels で、まだ入れない人がいるとき', () => {
  it(
    '作らずに、セッションの名前と日程・入れない人の名前・作るかどうかのボタンを、実行した人にだけ見せる',
    {
      meta: {
        criteria: [
          'discord.channels.missing.confirm#not-in-server',
          'discord.channels.missing.confirm#unlinked',
        ],
      },
    },
    async () => {
      const world = install(
        [MINATO, UNLINKED, SHIORI],
        [CO_GM, MINATO, SHIORI],
      );
      expect(await runChannels()).toEqual({
        type: InteractionResponseType.DeferredChannelMessageWithSource,
        data: { flags: MessageFlags.Ephemeral },
      });
      expect(world.replies.map(({ content }) => content)).toEqual([
        [
          '**「深海の図書館」（12月5日）のチャンネルに、まだ入れない人が4人います。このまま作成しますか？**',
          'サーバー未参加: 司書、ミナト、しお\\_り',
          'Discord未連携: 灯台守',
          '',
          'あとから参加・連携した人も、自動で入れるようになります。',
        ].join('\n'),
      ]);
      expect(labelsOf(world.replies[0])).toEqual([
        'キャンセル',
        'このまま作成',
      ]);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([]);
    },
  );

  it('当てはまる人のいない行は出さず、日程の調整中は、前回の日程が残っていても日程未定と書く', async () => {
    const world = install([UNLINKED], [], { schedule_phase: 'ADJUSTING' });
    await runChannels();
    expect(world.replies.at(-1)?.content).toMatch(
      /^\*\*「深海の図書館」（日程未定）のチャンネルに、まだ入れない人が1人います。このまま作成しますか？\*\*\nDiscord未連携: 灯台守\n\nあとから/,
    );
  });

  it('大勢が入れなくても、名前を省いて本文の上限に収める', async () => {
    const people = Array.from({ length: 30 }, (_, index) => ({
      id: `01J000000000000000000001${index + 10}`,
      nickname: `*${'長'.repeat(49)}`,
      discordId: index % 2 === 0 ? `3000000000000001${index + 10}` : null,
      type: 'SPECTATOR' as const,
    }));
    const world = install(people, people);
    await runChannels();
    const content = String(world.replies.at(-1)?.content);
    expect(content).toContain('まだ入れない人が30人います');
    expect(content).toContain('、ほか5人\nDiscord未連携');
    expect(content.length).toBeLessThanOrEqual(2000);
  });

  it(
    '「このまま作成」で、選んだテンプレートで作り、作った時点でまだ入れない人の名前を返信する',
    { meta: { criteria: ['discord.channels.missing.proceed'] } },
    async () => {
      const world = install([MINATO, UNLINKED, SHIORI], [MINATO, SHIORI]);
      await runChannels('text_only');
      world.absentUsers.delete(String(SHIORI.discordId));
      expect(await press(world, 'このまま作成')).toEqual({
        type: InteractionResponseType.UpdateMessage,
        data: { content: 'チャンネルを作成しています。', components: [] },
      });
      const channelUrl = `https://discord.com/channels/${GUILD}/${world.channelIds(GUILD)[1]}`;
      expect(world.replies.at(-1)).toEqual({
        content: [
          `チャンネルを作成しました: ${channelUrl}`,
          'テンプレート: テキストのみ',
          'PC 別チャンネル: 2個',
          '',
          '**まだ入れない人**',
          'サーバー未参加: ミナト',
          'Discord未連携: 灯台守',
          '',
          '参加確定・日程確定・サーバー参加・Discord連携は10分ごとに自動で反映されます。セッションの終了・中止から7日後にチャンネルは削除されます。',
        ].join('\n'),
        components: [],
      });
    },
  );

  it(
    '「キャンセル」で、作らずにそのことを表示する',
    { meta: { criteria: ['discord.channels.missing.cancel'] } },
    async () => {
      const world = install([UNLINKED]);
      await runChannels();
      expect(await press(world, 'キャンセル')).toEqual({
        type: InteractionResponseType.UpdateMessage,
        data: { content: 'チャンネルを作成しませんでした。', components: [] },
      });
      expect(world.channelIds(GUILD)).toEqual([]);
    },
  );

  it('作成済みなら、入れない人がいても確認を出さずに作成済みと知らせる', async () => {
    const world = install([UNLINKED]);
    await runChannels();
    await press(world, 'このまま作成');
    await runChannels();
    expect(world.replies.at(-1)).toEqual({
      content: expect.stringContaining('チャンネルは作成済みです'),
      components: [],
    });
  });

  it(
    'サーバーに参加しているかを確かめられなければ、作らずに知らせる',
    { meta: { criteria: ['discord.channels.missing.check-failed'] } },
    async () => {
      const world = install([MINATO]);
      world.intercept(({ path }) =>
        path.endsWith(`/members/${MINATO.discordId}`)
          ? Response.json({}, { status: 500 })
          : null,
      );
      await runChannels();
      expect(world.replies).toEqual([
        {
          content:
            'Discord またはサーバーと通信できず、チャンネルを作成できませんでした。',
          components: [],
        },
      ]);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.rows(RECORDS)).toEqual([]);
    },
  );

  it(
    'あとからサーバーに参加した人と連携した人は、次の定期の処理で、役割と番号に応じたチャンネルに入れる',
    {
      meta: {
        criteria: [
          'discord.channels.missing.joined-later#joined',
          'discord.channels.missing.joined-later#linked',
        ],
      },
    },
    async () => {
      const world = install([MINATO, UNLINKED], [MINATO]);
      await runChannels('text_only');
      await press(world, 'このまま作成');
      const names = new Map(
        world
          .channelIds(GUILD)
          .map((id, index) => [id, world.channelNames(GUILD)[index]]),
      );
      const runAndListGranted = async () => {
        const before = world.calls.length;
        await runChannelMaintenance(env, new Date());
        return world.calls
          .slice(before)
          .filter(({ method }) => method === 'PUT')
          .map(({ path }) => {
            const [, channelId = '', , userId] = path.slice(1).split('/');
            return `${userId} ${names.get(channelId)}`;
          })
          .toSorted();
      };

      world.absentUsers.clear();
      expect(await runAndListGranted()).toEqual(
        ['PC1', '一般', '共通情報'].map(
          (name) => `${MINATO.discordId} ${name}`,
        ),
      );

      const linkedId = '300000000000000013';
      for (const row of world.rows('users')) {
        if (row.user_id === UNLINKED.id) row.discord_account_id = linkedId;
      }
      expect(await runAndListGranted()).toEqual(
        ['PC2', '一般', '共通情報'].map((name) => `${linkedId} ${name}`),
      );
    },
  );
});

describe('/channels で、全員が入れるとき', () => {
  const crowd = Array.from({ length: 12 }, (_, index) => ({
    id: `01J000000000000000000001${index + 10}`,
    nickname: `参加者${index}`,
    discordId: `3000000000000001${index + 10}`,
    type: index < 4 ? ('PLAYER' as const) : ('SPECTATOR' as const),
  }));

  it(
    '確認を挟まずに作る',
    { meta: { criteria: ['discord.channels.missing.all-present'] } },
    async () => {
      const world = install(crowd);
      const count = await countCalls(world, () => runChannels());
      expect(world.channelNames(GUILD)).toContain('PC4');
      expect(world.replies).toEqual([
        {
          content: expect.stringMatching(
            /^チャンネルを作成しました[^*]*\n参加確定・日程確定は10分ごとに/,
          ),
          components: [],
        },
      ]);
      expect(count).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
    },
  );

  it(
    '確認と作成が1回の処理に収まらなければ、作るかどうかだけを確認し、押されたら作る',
    { meta: { criteria: ['discord.channels.missing.too-many'] } },
    async () => {
      const world = install(
        crowd.map((person, index) => ({
          ...person,
          type: index < 8 ? 'PLAYER' : 'SPECTATOR',
        })),
        [],
        { max_participant_count: 8 },
      );
      const first = await countCalls(world, () => runChannels(TEMPLATE));
      expect(first).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
      expect(world.channelIds(GUILD)).toEqual([]);
      expect(world.replies.at(-1)?.content).toBe(
        '**「深海の図書館」（12月5日）のチャンネルを作成しますか？**',
      );
      const second = await countCalls(world, () =>
        press(world, 'このまま作成'),
      );
      expect(second).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
      expect(world.channelIds(GUILD)).toHaveLength(26);
      // 作成と同じ処理で確かめられるのは、ほかの GM を含めて8人まで
      expect(world.replies.at(-1)?.content).toContain(
        '**まだ入れない人**\nこのあと確認: 参加者7、参加者8、参加者9、参加者10、参加者11\n',
      );
    },
  );

  it('40人近くいても、確認までが1回の処理に収まる', async () => {
    const world = install(
      Array.from({ length: 45 }, (_, index) => ({
        ...MINATO,
        id: `01J000000000000000000001${index + 10}`,
        discordId: `3000000000000001${index + 10}`,
      })),
    );
    expect(await countCalls(world, () => runChannels())).toBeLessThanOrEqual(
      SUBREQUEST_LIMIT,
    );
    expect(world.replies.at(-1)?.content).toContain('作成しますか？');
  });

  it('チャンネルが少ないテンプレートで途中で失敗しても、片付けまで1回の処理に収まる', async () => {
    const spectators = crowd.slice(4).map((person) => ({
      ...person,
      id: person.id.replace('0001', '0002'),
      discordId: person.discordId.replace('0001', '0002'),
    }));
    const world = install([...crowd, ...spectators]);
    world.intercept(({ service, method, body }) =>
      service === 'db' && method === 'PATCH' && body.includes('"is_ready":true')
        ? Response.json({ message: 'down' }, { status: 500 })
        : null,
    );
    await runChannels('simple');
    const count = await countCalls(world, () => press(world, 'このまま作成'));
    expect(world.replies.at(-1)?.content).toContain('作成できませんでした');
    expect(world.channelIds(GUILD)).toEqual([]);
    expect(count).toBeLessThanOrEqual(SUBREQUEST_LIMIT);
  });
});
