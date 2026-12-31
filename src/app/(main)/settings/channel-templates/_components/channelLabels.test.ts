import { describe, expect, it } from 'vitest';

import { listAccessLabels, listCreatedChannels } from './channelLabels';

import type { TemplateChannel } from '@/lib/channelTemplates/schema';

const channel = (overrides: Partial<TemplateChannel>): TemplateChannel => ({
  name: '密談',
  kind: 'text',
  audience: 'slots',
  readOnly: false,
  slots: [],
  ...overrides,
});

describe('listAccessLabels', () => {
  it('選んだ順によらず、番号の順に並べる', () => {
    expect(listAccessLabels(channel({ slots: [3, 1] }))).toEqual([
      'PC1・PC3',
      '閲覧・投稿',
    ]);
  });

  it('番号を選んでいなければ「PC未選択」とする', () => {
    expect(listAccessLabels(channel({ readOnly: true }))).toEqual([
      'PC未選択',
      '閲覧のみ',
    ]);
  });
});

describe('listCreatedChannels', () => {
  it('対象の番号のうち、人数に届くものだけを見られる人にする', () => {
    const channels = [channel({ slots: [1, 3], readOnly: true })];
    expect(listCreatedChannels(channels, 3)[0]?.access).toBe(
      'GM・PC1・PC3のPL（閲覧のみ）',
    );
    expect(listCreatedChannels(channels, 2)[0]?.access).toBe(
      'GM・PC1のPL（閲覧のみ）',
    );
  });

  it('対象の番号に人がいなければ、GMだけになると示す', () => {
    expect(listCreatedChannels([channel({ slots: [4] })], 3)[0]?.access).toBe(
      'GMのみ（該当するPCなし）',
    );
  });

  it('テキストの名前だけを小文字にし、空白を「-」にする', () => {
    const channels = [
      channel({ name: ' Main  Room ', audience: 'members' }),
      channel({ name: 'Main Room', kind: 'voice', audience: 'members' }),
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
