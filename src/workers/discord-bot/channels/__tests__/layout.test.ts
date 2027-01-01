import { ChannelType, PermissionFlagsBits } from 'discord-api-types/v10';
import { describe, expect, it } from 'vitest';

import { buildChannelLayout, formatCategoryName } from '../layout';
import { grantsOf, slotsOf } from './storedChannel';

import { CHANNEL_TEMPLATE_PRESETS } from '@/lib/channelTemplates/presets';

import type { ChannelLayoutInput } from '../layout';

const GUILD = '100000000000000001';
const BOT = '200000000000000001';
const GM = '300000000000000001';
const PL1 = '300000000000000002';
const PL2 = '300000000000000003';
const SPECTATOR = '300000000000000004';

const input = (
  overrides: Partial<ChannelLayoutInput> = {},
): ChannelLayoutInput => ({
  templateChannels: CHANNEL_TEMPLATE_PRESETS.standard.channels,
  sessionName: '狂気山脈',
  scheduleStarts: [],
  playerSlotCount: 3,
  guildId: GUILD,
  botUserId: BOT,
  viewers: {
    keepers: [GM],
    players: [PL1, PL2],
    spectators: [SPECTATOR],
    slots: slotsOf({ 1: PL1, 2: PL2 }),
  },
  ...overrides,
});

/** そのチャンネルを見られるメンバー（@everyone 以外） */
const viewersOf = (
  overwrites: { id: string | number; allow?: string | null | undefined }[],
) =>
  overwrites
    .filter(
      (o) =>
        o.id !== GUILD &&
        (BigInt(o.allow ?? '0') & PermissionFlagsBits.ViewChannel) !==
          BigInt(0),
    )
    .map((o) => o.id);

describe('formatCategoryName', () => {
  it('日程未確定なら「日程調整中」を付ける', () => {
    expect(formatCategoryName('卓A', [])).toBe('[日程調整中]卓A');
  });

  it('同じ月の複数日は日だけを続ける（日本時間）', () => {
    expect(
      formatCategoryName('卓A', [
        new Date('2026-12-20T11:00:00Z'),
        new Date('2026-12-19T11:00:00Z'),
        new Date('2026-12-19T14:00:00Z'),
      ]),
    ).toBe('[12/19,20]卓A');
  });

  it('月をまたぐときは月も付ける', () => {
    expect(
      formatCategoryName('卓A', [
        new Date('2026-12-31T11:00:00Z'),
        new Date('2026-12-31T16:00:00Z'), // 1/1 01:00 JST
      ]),
    ).toBe('[12/31,1/1]卓A');
  });

  it('100文字を超える名前は切り詰める', () => {
    expect(formatCategoryName('あ'.repeat(200), [])).toHaveLength(100);
  });
});

describe('buildChannelLayout', () => {
  it('標準のテンプレートを PC の数に合わせて展開する', () => {
    const layout = buildChannelLayout(input());
    expect(layout.channels.map((c) => [c.stored.name, c.type])).toEqual([
      ['一般', ChannelType.GuildText],
      ['共通情報', ChannelType.GuildText],
      ['PC1', ChannelType.GuildText],
      ['PC2', ChannelType.GuildText],
      ['PC3', ChannelType.GuildText],
      ['観戦', ChannelType.GuildText],
      ['解説', ChannelType.GuildText],
      ['全体会議', ChannelType.GuildVoice],
      ['密談場所1', ChannelType.GuildVoice],
    ]);
  });

  it('@everyone からは見えず、カテゴリは Bot と進行役だけが見られる', () => {
    const layout = buildChannelLayout(input());
    expect(layout.categoryOverwrites).toContainEqual(
      expect.objectContaining({
        id: GUILD,
        deny: PermissionFlagsBits.ViewChannel.toString(),
      }),
    );
    expect(viewersOf(layout.categoryOverwrites)).toEqual([BOT, GM]);
  });

  it('チャンネルを見られる人に権限を付け、付けた権限を記録に残す', () => {
    const { channels } = buildChannelLayout(input());
    const byName = (name: string) =>
      channels.find((c) => c.stored.name === name);
    const summary = (name: string) => {
      const channel = byName(name);
      return {
        viewers: viewersOf(channel?.permissionOverwrites ?? []).sort(),
        granted: (channel?.stored.granted ?? [])
          .map((grant) => grant.discord_user_id)
          .sort(),
      };
    };
    expect(summary('一般')).toEqual({
      viewers: [BOT, GM, PL1, PL2],
      granted: [GM, PL1, PL2],
    });
    expect(summary('観戦')).toEqual({
      viewers: [BOT, GM, PL1, PL2, SPECTATOR],
      granted: [GM, PL1, PL2, SPECTATOR],
    });
    expect(summary('PC2')).toEqual({
      viewers: [BOT, GM, PL2],
      granted: [GM, PL2],
    });
    expect(summary('PC3')).toEqual({ viewers: [BOT, GM], granted: [GM] });
  });

  it('対象のPCと、PL・観戦者それぞれの権限を、記録に残す', () => {
    const { channels } = buildChannelLayout(
      input({
        templateChannels: [
          {
            name: '秘匿',
            kind: 'text',
            isPerPlayer: false,
            playerAccess: 'read',
            spectatorAccess: 'hidden',
            target: 'slots',
            slots: [2, 4],
          },
          {
            name: 'HO',
            kind: 'text',
            isPerPlayer: true,
            playerAccess: 'write',
            spectatorAccess: 'read',
            // 「PLの数だけ作る」の前に選んでいた対象は、使わない
            target: 'slots',
            slots: [2],
          },
        ],
        playerSlotCount: 1,
      }),
    );
    expect(channels.map((c) => c.stored)).toEqual([
      {
        name: '秘匿',
        kind: 'text',
        player_access: 'read',
        spectator_access: 'hidden',
        target: 'slots',
        slot: null,
        slots: [2, 4],
        granted: grantsOf({ [GM]: 'write', [PL2]: 'read' }),
      },
      {
        name: 'HO1',
        kind: 'text',
        player_access: 'write',
        spectator_access: 'read',
        target: 'slots',
        slot: 1,
        slots: [1],
        granted: grantsOf({
          [GM]: 'write',
          [PL1]: 'write',
          [SPECTATOR]: 'read',
        }),
      },
    ]);
  });
});
