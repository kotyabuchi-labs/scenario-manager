import { z } from 'zod';

import { isValidUlid } from '@/lib/validateUlid';

import type { ChannelTemplate, TemplateChannel } from './schema';

/**
 * 既定のテンプレート。利用者は直せず、複製して自分のテンプレートにする。
 * 増やすときは、DB の session_channel_templates の制約と write_session_channel_template にも足す
 */
export const channelTemplatePresetIdSchema = z.enum([
  'standard',
  'simple',
  'text_only',
]);

/** 選ぶチャンネル構成。既定のテンプレートの ID か、利用者が作ったテンプレートの ID */
export const channelTemplateIdSchema = z.union([
  channelTemplatePresetIdSchema,
  z.string().refine(isValidUlid),
]);

export type ChannelTemplatePresetId = z.infer<
  typeof channelTemplatePresetIdSchema
>;

/** 選んでいないときに使う構成 */
export const DEFAULT_TEMPLATE_ID: ChannelTemplatePresetId = 'standard';

/** 足したばかりのチャンネル。PL 全員が投稿でき、観戦者には見えない */
export const NEW_CHANNEL: Omit<TemplateChannel, 'name'> = {
  kind: 'text',
  isPerPlayer: false,
  playerAccess: 'write',
  spectatorAccess: 'hidden',
  target: 'all',
  slots: [],
};

type ChannelTemplatePreset = ChannelTemplate & {
  /** 含まれるチャンネルの説明 */
  summary: string;
};

const channel = (
  name: string,
  overrides: Partial<TemplateChannel> = {},
): TemplateChannel => ({ ...NEW_CHANNEL, name, ...overrides });

const GENERAL = channel('一般');
const SHARED_INFO = channel('共通情報');
const PER_PLAYER = channel('PC', { isPerPlayer: true });
const MEETING = channel('全体会議', {
  kind: 'voice',
  spectatorAccess: 'write',
});

/** 新しいテンプレートに最初から入れておくチャンネル */
export const BLANK_CHANNELS = [GENERAL];

export const CHANNEL_TEMPLATE_PRESETS: Record<
  ChannelTemplatePresetId,
  ChannelTemplatePreset
> = {
  // テキストチャンネル名は Discord 側で英字が小文字になる（PC1 → pc1）。照合は channel_id で行う
  standard: {
    name: '標準',
    summary: '一般・共通情報・PC別・観戦・解説・VC2つ',
    channels: [
      GENERAL,
      SHARED_INFO,
      PER_PLAYER,
      channel('観戦', { spectatorAccess: 'write' }),
      channel('解説', { spectatorAccess: 'write' }),
      MEETING,
      channel('密談場所1', { kind: 'voice' }),
    ],
  },
  simple: {
    name: 'シンプル',
    summary: '一般・PC別・VC1つ',
    channels: [GENERAL, PER_PLAYER, MEETING],
  },
  text_only: {
    name: 'テキストのみ',
    summary: '一般・共通情報・PC別',
    channels: [GENERAL, SHARED_INFO, PER_PLAYER],
  },
};
