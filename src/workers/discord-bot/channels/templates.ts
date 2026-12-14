/**
 * セッション用チャンネルの既定テンプレート。
 * テンプレートの編集機能は後回しのため、コード内の定数として持つ（DB には置かない）。
 */

/**
 * チャンネルを見られる範囲
 * - players: GM と PL
 * - members: GM・PL・観戦者
 * - per_player: GM と割り当てた PL 1人（PC1〜PCn に展開する）
 */
type ChannelAudience = 'players' | 'members' | 'per_player';

type TemplateChannel = {
  /** per_player の場合は接頭辞（「PC」→ PC1, PC2 ...） */
  name: string;
  kind: 'text' | 'voice';
  audience: ChannelAudience;
};

type SessionChannelTemplate = {
  label: string;
  channels: readonly TemplateChannel[];
};

export const SESSION_CHANNEL_TEMPLATE_IDS = [
  'standard',
  'simple',
  'text_only',
] as const;

type SessionChannelTemplateId = (typeof SESSION_CHANNEL_TEMPLATE_IDS)[number];

const PER_PLAYER_PREFIX = 'PC';

export const SESSION_CHANNEL_TEMPLATES: Record<
  SessionChannelTemplateId,
  SessionChannelTemplate
> = {
  // テキストチャンネル名は Discord 側で英字が小文字になる（PC1 → pc1）。照合は channel_id で行う
  standard: {
    label: '標準（一般・共通情報・PC別・観戦・解説・VC2つ）',
    channels: [
      { name: '一般', kind: 'text', audience: 'players' },
      { name: '共通情報', kind: 'text', audience: 'players' },
      { name: PER_PLAYER_PREFIX, kind: 'text', audience: 'per_player' },
      { name: '観戦', kind: 'text', audience: 'members' },
      { name: '解説', kind: 'text', audience: 'members' },
      { name: '全体会議', kind: 'voice', audience: 'members' },
      { name: '密談場所1', kind: 'voice', audience: 'players' },
    ],
  },
  simple: {
    label: 'シンプル（一般・PC別・VC1つ）',
    channels: [
      { name: '一般', kind: 'text', audience: 'players' },
      { name: PER_PLAYER_PREFIX, kind: 'text', audience: 'per_player' },
      { name: '全体会議', kind: 'voice', audience: 'members' },
    ],
  },
  text_only: {
    label: 'テキストのみ（一般・共通情報・PC別）',
    channels: [
      { name: '一般', kind: 'text', audience: 'players' },
      { name: '共通情報', kind: 'text', audience: 'players' },
      { name: PER_PLAYER_PREFIX, kind: 'text', audience: 'per_player' },
    ],
  },
};

export type {
  ChannelAudience,
  SessionChannelTemplate,
  SessionChannelTemplateId,
  TemplateChannel,
};
