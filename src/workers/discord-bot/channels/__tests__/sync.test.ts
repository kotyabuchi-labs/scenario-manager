import { describe, expect, it } from 'vitest';

import { normalizeMembers, planChannelSync } from '../sync';

import type { MemberSets, StoredChannel } from '../types';

const CATEGORY = 'cat';
const GM = 'gm';
const PL1 = 'pl1';
const PL2 = 'pl2';
const PL3 = 'pl3';
const WATCHER = 'watcher';

const channel = (
  overrides: Partial<StoredChannel> & Pick<StoredChannel, 'channel_id'>,
): StoredChannel => ({
  name: overrides.channel_id,
  kind: 'text',
  audience: 'players',
  slot: null,
  assigned_discord_user_id: null,
  ...overrides,
});

const CHANNELS: StoredChannel[] = [
  channel({ channel_id: 'general', audience: 'players' }),
  channel({ channel_id: 'watch', audience: 'members' }),
  channel({
    channel_id: 'pc1',
    audience: 'per_player',
    slot: 1,
    assigned_discord_user_id: PL1,
  }),
  channel({
    channel_id: 'pc2',
    audience: 'per_player',
    slot: 2,
    assigned_discord_user_id: null,
  }),
];

const members = (overrides: Partial<MemberSets> = {}): MemberSets => ({
  keepers: [GM],
  players: [PL1],
  spectators: [],
  ...overrides,
});

const plan = (input: {
  synced?: MemberSets;
  current?: MemberSets;
  channels?: StoredChannel[];
  categoryName?: string | null;
  scheduleStarts?: Date[];
}) =>
  planChannelSync({
    categoryId: CATEGORY,
    categoryName:
      input.categoryName === undefined ? '[日程調整中]卓A' : input.categoryName,
    channels: input.channels ?? CHANNELS,
    synced: input.synced ?? members(),
    current: input.current ?? members(),
    sessionName: '卓A',
    scheduleStarts: input.scheduleStarts ?? [],
  });

describe('normalizeMembers', () => {
  it('GM を優先し、同じ人を複数の役割に入れない', () => {
    expect(
      normalizeMembers({
        keepers: [GM, GM],
        players: [GM, PL1, PL1],
        spectators: [PL1, WATCHER],
      }),
    ).toEqual({ keepers: [GM], players: [PL1], spectators: [WATCHER] });
  });
});

describe('planChannelSync', () => {
  it('変化が無ければ操作は無い', () => {
    const result = plan({});
    expect(result.actions).toEqual([]);
    expect(result.channels).toEqual(CHANNELS);
  });

  it('新しく確定した PL に PL 向けチャンネルと空いている PC チャンネルの権限を付ける', () => {
    const result = plan({ current: members({ players: [PL1, PL2] }) });
    expect(result.actions).toEqual([
      { kind: 'grant', channelId: 'general', discordUserId: PL2 },
      { kind: 'grant', channelId: 'watch', discordUserId: PL2 },
      { kind: 'grant', channelId: 'pc2', discordUserId: PL2 },
    ]);
    expect(result.channels.find((c) => c.channel_id === 'pc2')).toMatchObject({
      assigned_discord_user_id: PL2,
    });
    expect(result.syncedMembers.players).toEqual([PL1, PL2]);
  });

  it('PC チャンネルが足りなければ割り当てずに共通チャンネルだけ付ける', () => {
    const full = CHANNELS.map((c) =>
      c.channel_id === 'pc2' ? { ...c, assigned_discord_user_id: PL2 } : c,
    );
    const result = plan({
      channels: full,
      synced: members({ players: [PL1, PL2] }),
      current: members({ players: [PL1, PL2, PL3] }),
    });
    expect(result.actions).toEqual([
      { kind: 'grant', channelId: 'general', discordUserId: PL3 },
      { kind: 'grant', channelId: 'watch', discordUserId: PL3 },
    ]);
  });

  it('参加を外れた PL の権限を外し、その PC チャンネルを次の PL に回す', () => {
    const result = plan({
      synced: members({ players: [PL1] }),
      current: members({ players: [PL3] }),
    });
    expect(result.actions).toEqual(
      expect.arrayContaining([
        { kind: 'grant', channelId: 'general', discordUserId: PL3 },
        { kind: 'revoke', channelId: 'general', discordUserId: PL1 },
        { kind: 'grant', channelId: 'pc1', discordUserId: PL3 },
        { kind: 'revoke', channelId: 'pc1', discordUserId: PL1 },
      ]),
    );
    expect(result.channels.find((c) => c.channel_id === 'pc1')).toMatchObject({
      assigned_discord_user_id: PL3,
    });
    expect(result.channels.find((c) => c.channel_id === 'pc2')).toMatchObject({
      assigned_discord_user_id: null,
    });
  });

  it('観戦者は観戦者も見られるチャンネルにだけ付ける', () => {
    const result = plan({ current: members({ spectators: [WATCHER] }) });
    expect(result.actions).toEqual([
      { kind: 'grant', channelId: 'watch', discordUserId: WATCHER },
    ]);
  });

  it('GM が替わったらカテゴリと全チャンネルの権限を付け替える', () => {
    const result = plan({ current: members({ keepers: ['gm2'] }) });
    const grants = result.actions.filter((a) => a.kind === 'grant');
    const revokes = result.actions.filter((a) => a.kind === 'revoke');
    expect(grants.map((a) => a.channelId)).toEqual([
      CATEGORY,
      'general',
      'watch',
      'pc1',
      'pc2',
    ]);
    expect(revokes).toHaveLength(5);
  });

  it('日程が確定したらカテゴリ名を変える', () => {
    const result = plan({
      scheduleStarts: [new Date('2026-12-19T11:00:00Z')],
    });
    expect(result.actions).toEqual([
      { kind: 'rename', channelId: CATEGORY, name: '[12/19]卓A' },
    ]);
    expect(result.categoryName).toBe('[12/19]卓A');
  });

  it('付与できず記録から外した PL には、割り当て済みの PC チャンネルにも付け直す', () => {
    const result = plan({
      synced: members({ players: [] }),
      current: members({ players: [PL1] }),
    });
    expect(result.actions).toEqual([
      { kind: 'grant', channelId: 'general', discordUserId: PL1 },
      { kind: 'grant', channelId: 'watch', discordUserId: PL1 },
      { kind: 'grant', channelId: 'pc1', discordUserId: PL1 },
    ]);
  });
});
