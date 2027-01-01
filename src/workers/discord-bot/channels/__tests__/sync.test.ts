import { describe, expect, it } from 'vitest';

import { planChannelSync } from '../sync';
import { grantsOf, slotsOf, storedChannel } from './storedChannel';

import type { SessionViewers } from '../access';
import type { ChannelState, StoredChannel } from '../types';

const CHANNELS: StoredChannel[] = [
  storedChannel('general', {
    granted: grantsOf({ gm: 'write', pl1: 'write' }),
  }),
  storedChannel('pc1', {
    target: 'slots',
    slot: 1,
    slots: [1],
    granted: grantsOf({ gm: 'write', pl1: 'write' }),
  }),
  storedChannel('handout', {
    target: 'slots',
    slots: [2],
    player_access: 'read',
    granted: grantsOf({ gm: 'write' }),
  }),
];
const VIEWERS = {
  keepers: ['gm'],
  players: ['pl1'],
  spectators: [],
  slots: slotsOf({ 1: 'pl1' }),
};

const plan = (input: {
  viewers?: Partial<SessionViewers>;
  state?: ChannelState;
  categoryName?: string | null;
  scheduleStarts?: Date[];
}) => {
  const { actions, categoryName } = planChannelSync({
    categoryName: input.categoryName ?? '[日程調整中]卓A',
    state: input.state ?? {
      channels: CHANNELS,
      synced: { keepers: ['gm'], slots: slotsOf({}) },
    },
    viewers: { ...VIEWERS, ...input.viewers },
    sessionName: '卓A',
    scheduleStarts: input.scheduleStarts ?? [],
  });
  return {
    categoryName,
    actions: actions.map((action) => [
      action.kind,
      action.channel?.channel_id ?? 'category',
      action.discordUserId,
      ...(action.kind === 'grant' ? [action.access] : []),
    ]),
  };
};

describe('planChannelSync', () => {
  it('変化が無ければ操作は無い', () => {
    expect(plan({})).toEqual({ actions: [], categoryName: null });
  });

  it('新しく確定した PL に、対象のチャンネルの権限を付ける', () => {
    expect(
      plan({
        viewers: {
          players: ['pl1', 'pl2'],
          slots: slotsOf({ 1: 'pl1', 2: 'pl2' }),
        },
      }).actions,
    ).toEqual([
      ['grant', 'general', 'pl2', 'write'],
      ['grant', 'handout', 'pl2', 'read'],
    ]);
  });

  it('担当が入れ替わったら、外す操作をすべて先に行う', () => {
    expect(
      plan({ viewers: { slots: slotsOf({ 1: 'pl2', 2: 'pl1' }) } }).actions,
    ).toEqual([
      ['revoke', 'pc1', 'pl1'],
      ['grant', 'pc1', 'pl2', 'write'],
      ['grant', 'handout', 'pl1', 'read'],
    ]);
  });

  it('進行役が替わったら、カテゴリとすべてのチャンネルの権限を付け替える', () => {
    const { actions } = plan({ viewers: { keepers: ['gm2'] } });
    const targets = ['category', 'general', 'pc1', 'handout'];
    expect(actions).toEqual([
      ...targets.map((target) => ['revoke', target, 'gm']),
      ...targets.map((target) => ['grant', target, 'gm2', 'write']),
    ]);
  });

  it('できることが変わった人には、付け直す', () => {
    const channels = [
      storedChannel('handout', {
        player_access: 'read',
        granted: grantsOf({ pl1: 'write' }),
      }),
    ];
    expect(
      plan({
        viewers: { keepers: [] },
        state: { channels, synced: { keepers: [], slots: slotsOf({}) } },
      }).actions,
    ).toEqual([['grant', 'handout', 'pl1', 'read']]);
  });

  it('日程が確定したらカテゴリ名を変える', () => {
    expect(
      plan({ scheduleStarts: [new Date('2026-12-19T11:00:00Z')] }),
    ).toEqual({ actions: [], categoryName: '[12/19]卓A' });
  });
});
