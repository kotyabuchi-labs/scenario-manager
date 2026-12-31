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

type ChannelTemplatePreset = ChannelTemplate & {
  /** 含まれるチャンネルの説明 */
  summary: string;
};

type PresetChannel = Pick<TemplateChannel, 'name' | 'kind' | 'audience'>;

/** 既定のテンプレートは、どのチャンネルも、見られる人の全員が投稿できる */
const writable = (channels: PresetChannel[]): TemplateChannel[] =>
  channels.map((channel) => ({ ...channel, readOnly: false, slots: [] }));

const GENERAL: PresetChannel = {
  name: '一般',
  kind: 'text',
  audience: 'players',
};
const SHARED_INFO: PresetChannel = {
  name: '共通情報',
  kind: 'text',
  audience: 'players',
};
const PER_PLAYER: PresetChannel = {
  name: 'PC',
  kind: 'text',
  audience: 'per_player',
};
const MEETING: PresetChannel = {
  name: '全体会議',
  kind: 'voice',
  audience: 'members',
};

/** 新しいテンプレートに最初から入れておくチャンネル */
export const BLANK_CHANNELS = writable([GENERAL]);

export const CHANNEL_TEMPLATE_PRESETS: Record<
  ChannelTemplatePresetId,
  ChannelTemplatePreset
> = {
  // テキストチャンネル名は Discord 側で英字が小文字になる（PC1 → pc1）。照合は channel_id で行う
  standard: {
    name: '標準',
    summary: '一般・共通情報・PC別・観戦・解説・VC2つ',
    channels: writable([
      GENERAL,
      SHARED_INFO,
      PER_PLAYER,
      { name: '観戦', kind: 'text', audience: 'members' },
      { name: '解説', kind: 'text', audience: 'members' },
      MEETING,
      { name: '密談場所1', kind: 'voice', audience: 'players' },
    ]),
  },
  simple: {
    name: 'シンプル',
    summary: '一般・PC別・VC1つ',
    channels: writable([GENERAL, PER_PLAYER, MEETING]),
  },
  text_only: {
    name: 'テキストのみ',
    summary: '一般・共通情報・PC別',
    channels: writable([GENERAL, SHARED_INFO, PER_PLAYER]),
  },
};
