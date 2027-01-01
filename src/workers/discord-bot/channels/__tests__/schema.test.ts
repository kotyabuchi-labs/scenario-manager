import { describe, expect, it } from 'vitest';

import { parseChannelState } from '../schema';
import { grantsOf, slotsOf } from './storedChannel';

const base = { slot: null, assigned_discord_user_id: null };
const users = [{ user_id: 'user1', discord_account_id: 'd1' }];

describe('parseChannelState', () => {
  it('テンプレートの編集機能を出す前の記録を、いまの権限と番号の形で読む', () => {
    const state = parseChannelState(
      {
        channels: [
          {
            ...base,
            channel_id: 'general',
            name: '一般',
            kind: 'text',
            audience: 'players',
          },
          {
            ...base,
            channel_id: 'watch',
            name: '観戦',
            kind: 'text',
            audience: 'members',
          },
          {
            channel_id: 'pc1',
            name: 'PC1',
            kind: 'text',
            audience: 'per_player',
            slot: 1,
            assigned_discord_user_id: 'd1',
          },
          {
            channel_id: 'pc2',
            name: 'PC2',
            kind: 'text',
            audience: 'per_player',
            slot: 2,
            // 割り当てたあとにサーバーを抜け、権限の記録から外れた人
            assigned_discord_user_id: 'left',
          },
        ],
        synced_members: {
          keepers: ['gm'],
          players: ['d1'],
          spectators: ['watcher'],
        },
      },
      users,
    );
    expect(state?.channels.map((c) => [c.channel_id, c.granted])).toEqual([
      ['general', grantsOf({ gm: 'write', d1: 'write' })],
      ['watch', grantsOf({ gm: 'write', d1: 'write', watcher: 'write' })],
      ['pc1', grantsOf({ gm: 'write', d1: 'write' })],
      ['pc2', grantsOf({ gm: 'write' })],
    ]);
    expect(
      state?.channels.map((c) => [c.spectator_access, c.target, c.slots]),
    ).toEqual([
      ['hidden', 'all', []],
      ['write', 'all', []],
      ['hidden', 'slots', [1]],
      ['hidden', 'slots', [2]],
    ]);
    expect(state?.synced).toEqual({
      keepers: ['gm'],
      slots: slotsOf({ 1: 'user1' }),
    });
  });

  it('いまの記録は、そのまま読む', () => {
    const record = {
      channels: [
        {
          channel_id: 'secret',
          name: '秘匿',
          kind: 'text',
          player_access: 'read',
          spectator_access: 'hidden',
          target: 'slots',
          slot: null,
          slots: [1],
          granted: grantsOf({ gm: 'write', d1: 'read' }),
        },
      ],
      synced_members: { keepers: ['gm'], slots: slotsOf({ 1: 'user1' }) },
    };
    expect(parseChannelState(record, users)).toEqual({
      channels: record.channels,
      synced: record.synced_members,
    });
  });

  it('形が違う記録は読まない', () => {
    expect(
      parseChannelState({ channels: [{}], synced_members: {} }, users),
    ).toBeNull();
  });
});
