import { describe, expect, it } from 'vitest';

import { CHANNEL_TEMPLATE_PRESETS } from '../presets';
import { channelTemplateSchema } from '../schema';

import type { ChannelTemplate, TemplateChannel } from '../schema';

const text = (name: string): TemplateChannel => ({
  name,
  kind: 'text',
  isPerPlayer: false,
  playerAccess: 'write',
  spectatorAccess: 'hidden',
  target: 'all',
  slots: [],
});
const perPlayer = (name: string): TemplateChannel => ({
  name,
  kind: 'voice',
  isPerPlayer: true,
  playerAccess: 'read',
  spectatorAccess: 'hidden',
  target: 'all',
  slots: [],
});
const isValid = (input: Partial<ChannelTemplate>) =>
  channelTemplateSchema.safeParse({
    name: 'いつもの卓',
    channels: [text('一般')],
    ...input,
  }).success;

describe('channelTemplateSchema', () => {
  it('既定のテンプレートは、どれも規則に合う', () => {
    for (const preset of Object.values(CHANNEL_TEMPLATE_PRESETS)) {
      expect(isValid(preset), preset.name).toBe(true);
    }
  });

  it('テンプレートの名前は、空白を除いて1〜50文字', () => {
    expect(isValid({ name: 'あ'.repeat(50) })).toBe(true);
    expect(isValid({ name: 'あ'.repeat(51) })).toBe(false);
    expect(isValid({ name: ' 　' })).toBe(false);
  });

  it('チャンネルの名前は、番号を含めて100文字まで', () => {
    expect(isValid({ channels: [text('あ'.repeat(100))] })).toBe(true);
    expect(isValid({ channels: [text('あ'.repeat(101))] })).toBe(false);
    expect(isValid({ channels: [text(' ')] })).toBe(false);
    const numbered = (length: number) => [
      text('一般'),
      perPlayer('あ'.repeat(length)),
    ];
    expect(isValid({ channels: numbered(99) })).toBe(true);
    expect(isValid({ channels: numbered(100) })).toBe(false);
  });

  it('特定のPCは、1〜8の番号を1つ以上選ぶ', () => {
    const secret = (slots: number[]): TemplateChannel[] => [
      { ...text('密談'), target: 'slots', slots },
    ];
    expect(isValid({ channels: secret([1, 8]) })).toBe(true);
    expect(isValid({ channels: secret([]) })).toBe(false);
    expect(isValid({ channels: secret([9]) })).toBe(false);
  });

  it('対象のPCを使わない間は、番号を選んでいなくても受け付ける', () => {
    expect(
      isValid({
        channels: [
          {
            ...text('GM用'),
            target: 'slots',
            slots: [],
            playerAccess: 'hidden',
          },
          { ...perPlayer('PC'), target: 'slots', slots: [] },
        ],
      }),
    ).toBe(true);
  });

  it('1〜20種類で、プレイヤーが8人のときに25個まで', () => {
    const channels = (perPlayerCount: number, others: number) => [
      ...Array.from({ length: perPlayerCount }, () => perPlayer('PC')),
      ...Array.from({ length: others }, () => text('一般')),
    ];
    expect(isValid({ channels: [] })).toBe(false);
    expect(isValid({ channels: channels(0, 20) })).toBe(true);
    expect(isValid({ channels: channels(0, 21) })).toBe(false);
    expect(isValid({ channels: channels(3, 1) })).toBe(true);
    expect(isValid({ channels: channels(3, 2) })).toBe(false);
  });

  it('テキストチャンネルが1つも無いものは受け付けない', () => {
    expect(isValid({ channels: [perPlayer('密談')] })).toBe(false);
  });
});
