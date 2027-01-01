import { describe, expect, it } from 'vitest';

import { listAccessLabels, listCreatedChannels } from './channelLabels';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';

const channel = (overrides: Partial<TemplateChannel>): TemplateChannel => ({
  name: '密談',
  kind: 'text',
  isPerPlayer: false,
  playerAccess: 'write',
  spectatorAccess: 'hidden',
  target: 'slots',
  slots: [],
  ...overrides,
});

describe('listAccessLabels', () => {
  it('選んだ順によらず、番号の順に並べる', () => {
    expect(listAccessLabels(channel({ slots: [3, 1] }))).toEqual([
      { who: 'PC1・PC3', access: 'write' },
    ]);
  });

  it('番号を選んでいなければ「PC未選択」とする', () => {
    expect(listAccessLabels(channel({ playerAccess: 'read' }))).toEqual([
      { who: 'PC未選択', access: 'read' },
    ]);
  });
});

describe('listCreatedChannels', () => {
  const labelsOf = (overrides: Partial<TemplateChannel>, playerCount: number) =>
    listCreatedChannels([channel(overrides)], playerCount).map(
      ({ accessLabels }) => accessLabels,
    );

  it('対象の番号のうち、人数に届かないものを「該当なし」と分ける', () => {
    const overrides = { spectatorAccess: 'read' } as const;
    const spectators = { who: '観戦者', access: 'read' };
    expect(labelsOf({ ...overrides, slots: [1, 5] }, 5)).toEqual([
      [{ who: 'PC1・PC5', access: 'write' }, spectators],
    ]);
    expect(labelsOf({ ...overrides, slots: [1, 5] }, 4)).toEqual([
      [
        { who: 'PC1', access: 'write' },
        { who: 'PC5 該当なし', access: null },
        spectators,
      ],
    ]);
  });

  it('PLの数だけ作るものは、前に選んでいた対象によらず、番号ごとの担当を示す', () => {
    expect(labelsOf({ isPerPlayer: true, slots: [8] }, 2)).toEqual([
      [{ who: 'PC1', access: 'write' }],
      [{ who: 'PC2', access: 'write' }],
    ]);
  });

  it('テキストの名前だけを小文字にし、空白を「-」にする', () => {
    const channels = [
      channel({ name: ' Main  Room ', spectatorAccess: 'write' }),
      channel({ name: 'Main Room', kind: 'voice', spectatorAccess: 'write' }),
    ];
    expect(listCreatedChannels(channels, 2).map(({ name }) => name)).toEqual([
      'main-room',
      'Main Room',
    ]);
  });

  it('名前が空のチャンネルは並べない', () => {
    expect(listCreatedChannels([channel({ name: ' ' })], 2)).toEqual([]);
  });
});
