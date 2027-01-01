import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
} from 'discord-api-types/v10';
import { uniq } from 'ramda';

import { truncate } from '../notifications/format';
import {
  BOT_ALLOW,
  memberOverwrite,
  resolveGrants,
  toWriteGrants,
} from './access';

import {
  CHANNEL_NAME_MAX_LENGTH,
  usesSlots,
} from '@/lib/channelTemplates/schema';

import type { RESTAPIGuildCreateOverwrite } from 'discord-api-types/v10';
import type { TemplateChannel } from '@/lib/channelTemplates/schema';
import type { SessionViewers } from './access';
import type { Grant, StoredChannel } from './types';

const UNSCHEDULED_LABEL = '日程調整中';
const JST_TIME_ZONE = 'Asia/Tokyo';

const jstMonthDayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: JST_TIME_ZONE,
  month: 'numeric',
  day: 'numeric',
});

type ChannelSpec = {
  type: ChannelType.GuildText | ChannelType.GuildVoice;
  permissionOverwrites: RESTAPIGuildCreateOverwrite[];
  /** 作成の記録に残す内容 */
  stored: Omit<StoredChannel, 'channel_id'>;
};

type ChannelLayout = {
  categoryName: string;
  categoryOverwrites: RESTAPIGuildCreateOverwrite[];
  channels: ChannelSpec[];
};

type ChannelLayoutInput = {
  templateChannels: TemplateChannel[];
  sessionName: string;
  /** 確定した日程の開始日時。空なら日程調整中 */
  scheduleStarts: Date[];
  /** 「PLの数だけ作る」チャンネルの数 */
  playerSlotCount: number;
  guildId: string;
  botUserId: string;
  viewers: SessionViewers;
};

/** @everyone を閉じ、Bot と見られる人だけを通す。セッション外の人には見えない */
const toOverwrites = (
  { guildId, botUserId }: Pick<ChannelLayoutInput, 'guildId' | 'botUserId'>,
  kind: StoredChannel['kind'],
  granted: Grant[],
): RESTAPIGuildCreateOverwrite[] => [
  {
    // @everyone ロールの ID はサーバー ID と同じ
    id: guildId,
    type: OverwriteType.Role,
    deny: PermissionFlagsBits.ViewChannel.toString(),
  },
  {
    id: botUserId,
    type: OverwriteType.Member,
    allow: BOT_ALLOW.toString(),
  },
  ...granted.map(({ discord_user_id, access }) => ({
    id: discord_user_id,
    ...memberOverwrite(kind, access),
  })),
];

/** テンプレートの1行を、作るチャンネルの記録の形にする */
const expandChannel = (
  channel: TemplateChannel,
  playerSlotCount: number,
): Omit<StoredChannel, 'channel_id' | 'granted'>[] => {
  const isTargeted = usesSlots(channel);
  const base = {
    name: channel.name,
    kind: channel.kind,
    player_access: channel.playerAccess,
    spectator_access: channel.spectatorAccess,
    target: isTargeted ? ('slots' as const) : ('all' as const),
    slot: null,
    slots: isTargeted ? channel.slots : [],
  };
  return channel.isPerPlayer
    ? Array.from({ length: playerSlotCount }, (_, index) => ({
        ...base,
        name: `${channel.name}${index + 1}`,
        target: 'slots' as const,
        slot: index + 1,
        slots: [index + 1],
      }))
    : [base];
};

/**
 * カテゴリ名を作る。例: [12/19,20]シナリオ名 / [12/31,1/1]シナリオ名 / [日程調整中]シナリオ名
 */
export const formatCategoryName = (
  sessionName: string,
  scheduleStarts: Date[],
): string => {
  const sorted = [...scheduleStarts].sort((a, b) => a.getTime() - b.getTime());
  const monthDays = uniq(
    sorted.map((date) => jstMonthDayFormatter.format(date)),
  );
  let previousMonth: string | null = null;
  const labels = monthDays.map((monthDay) => {
    const [month, day] = monthDay.split('/');
    const label = month === previousMonth ? day : monthDay;
    previousMonth = month ?? null;
    return label;
  });
  const prefix = labels.length > 0 ? labels.join(',') : UNSCHEDULED_LABEL;
  return truncate(`[${prefix}]${sessionName}`, CHANNEL_NAME_MAX_LENGTH);
};

/**
 * テンプレートを展開し、作成するカテゴリとチャンネル（権限付き）を組み立てる
 */
export const buildChannelLayout = (
  input: ChannelLayoutInput,
): ChannelLayout => ({
  categoryName: formatCategoryName(input.sessionName, input.scheduleStarts),
  categoryOverwrites: toOverwrites(
    input,
    'text',
    toWriteGrants(input.viewers.keepers),
  ),
  channels: input.templateChannels
    .flatMap((channel) => expandChannel(channel, input.playerSlotCount))
    .map((channel) => {
      const granted = resolveGrants(channel, input.viewers);
      return {
        type:
          channel.kind === 'voice'
            ? ChannelType.GuildVoice
            : ChannelType.GuildText,
        permissionOverwrites: toOverwrites(input, channel.kind, granted),
        stored: { ...channel, granted },
      };
    }),
});

export type { ChannelLayout, ChannelLayoutInput, ChannelSpec };
