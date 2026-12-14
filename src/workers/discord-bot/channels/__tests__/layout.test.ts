import { ChannelType, PermissionFlagsBits } from 'discord-api-types/v10';
import { describe, expect, it } from 'vitest';

import {
  buildChannelLayout,
  formatCategoryName,
  MAX_PLAYER_CHANNELS,
} from '../layout';
import { SESSION_CHANNEL_TEMPLATES } from '../templates';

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
  template: SESSION_CHANNEL_TEMPLATES.standard,
  sessionName: '狂気山脈',
  scheduleStarts: [],
  playerSlotCount: 3,
  guildId: GUILD,
  botUserId: BOT,
  keeperDiscordUserIds: [GM],
  playerDiscordUserIds: [PL1, PL2],
  spectatorDiscordUserIds: [SPECTATOR],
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
  it('標準テンプレートを PC 数に合わせて展開する', () => {
    const layout = buildChannelLayout(input());
    expect(layout.channels.map((c) => [c.name, c.type])).toEqual([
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

  it('@everyone からは見えず、カテゴリは Bot と GM だけが見られる', () => {
    const layout = buildChannelLayout(input());
    expect(layout.categoryOverwrites).toContainEqual(
      expect.objectContaining({
        id: GUILD,
        deny: PermissionFlagsBits.ViewChannel.toString(),
      }),
    );
    expect(viewersOf(layout.categoryOverwrites)).toEqual([BOT, GM]);
  });

  it('PL 向けは観戦者に見せず、全員向けは観戦者にも見せる', () => {
    const layout = buildChannelLayout(input());
    const byName = (name: string) =>
      viewersOf(
        layout.channels.find((c) => c.name === name)?.permissionOverwrites ??
          [],
      );
    expect(byName('一般')).toEqual([BOT, GM, PL1, PL2]);
    expect(byName('観戦')).toEqual([BOT, GM, PL1, PL2, SPECTATOR]);
  });

  it('PC 別チャンネルは確定順に PL を1人ずつ割り当て、空きは GM だけが見られる', () => {
    const layout = buildChannelLayout(input());
    const pcs = layout.channels.filter((c) => c.audience === 'per_player');
    expect(pcs.map((c) => [c.slot, c.assignedDiscordUserId])).toEqual([
      [1, PL1],
      [2, PL2],
      [3, null],
    ]);
    expect(pcs.map((c) => viewersOf(c.permissionOverwrites))).toEqual([
      [BOT, GM, PL1],
      [BOT, GM, PL2],
      [BOT, GM],
    ]);
  });

  it('PC 数は上限で打ち切る', () => {
    const layout = buildChannelLayout(input({ playerSlotCount: 30 }));
    expect(
      layout.channels.filter((c) => c.audience === 'per_player'),
    ).toHaveLength(MAX_PLAYER_CHANNELS);
  });

  it('GM が PL を兼ねていても PC を割り当てない', () => {
    const layout = buildChannelLayout(
      input({ playerDiscordUserIds: [GM, PL1], spectatorDiscordUserIds: [] }),
    );
    expect(
      layout.channels.find((c) => c.slot === 1)?.assignedDiscordUserId,
    ).toBe(PL1);
  });
});
