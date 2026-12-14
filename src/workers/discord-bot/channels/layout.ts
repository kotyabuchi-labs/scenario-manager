import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
} from 'discord-api-types/v10';
import { isNil, uniq } from 'ramda';

import { truncate } from '../notifications/format';

import type { RESTAPIGuildCreateOverwrite } from 'discord-api-types/v10';
import type { ChannelAudience, SessionChannelTemplate } from './templates';

/** PC 別チャンネルの上限（1回の作成で使う Discord API 呼び出しを抑えるため） */
export const MAX_PLAYER_CHANNELS = 8;
/** Discord のチャンネル名の上限 */
const CHANNEL_NAME_MAX_LENGTH = 100;
const UNSCHEDULED_LABEL = '日程調整中';
const JST_TIME_ZONE = 'Asia/Tokyo';

const jstMonthDayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: JST_TIME_ZONE,
  month: 'numeric',
  day: 'numeric',
});

/** 参加者がチャンネルでできること（テキスト・ボイス共通で付与する） */
export const MEMBER_ALLOW =
  PermissionFlagsBits.ViewChannel |
  PermissionFlagsBits.SendMessages |
  PermissionFlagsBits.ReadMessageHistory |
  PermissionFlagsBits.Connect |
  PermissionFlagsBits.Speak;
/** Bot は後から名前・権限を変えたり削除したりするため管理権限も付ける */
const BOT_ALLOW =
  MEMBER_ALLOW |
  PermissionFlagsBits.ManageChannels |
  PermissionFlagsBits.ManageRoles;

type ChannelSpec = {
  name: string;
  type: ChannelType.GuildText | ChannelType.GuildVoice;
  audience: ChannelAudience;
  /** PC 別チャンネルの番号（1始まり）。それ以外は null */
  slot: number | null;
  /** PC 別チャンネルに割り当てた PL の Discord ユーザーID */
  assignedDiscordUserId: string | null;
  permissionOverwrites: RESTAPIGuildCreateOverwrite[];
};

type ChannelLayout = {
  categoryName: string;
  categoryOverwrites: RESTAPIGuildCreateOverwrite[];
  channels: ChannelSpec[];
};

type ChannelLayoutInput = {
  template: SessionChannelTemplate;
  sessionName: string;
  /** 確定した日程の開始日時。空なら日程調整中 */
  scheduleStarts: Date[];
  playerSlotCount: number;
  guildId: string;
  botUserId: string;
  /** 全チャンネルを見られる人（GM。GM 未設定ならセッション作成者） */
  keeperDiscordUserIds: string[];
  /** 確定済み PL（参加確定順）。先頭から PC1, PC2 ... に割り当てる */
  playerDiscordUserIds: string[];
  /** 確定済み観戦者 */
  spectatorDiscordUserIds: string[];
};

const memberOverwrite = (
  discordUserId: string,
  allow: bigint,
): RESTAPIGuildCreateOverwrite => ({
  id: discordUserId,
  type: OverwriteType.Member,
  allow: allow.toString(),
});

/** @everyone を閉じ、Bot と GM を通す。セッション外の人には見えない */
const baseOverwrites = (
  input: Pick<ChannelLayoutInput, 'guildId' | 'botUserId'>,
  keeperIds: string[],
): RESTAPIGuildCreateOverwrite[] => [
  {
    // @everyone ロールの ID はサーバー ID と同じ
    id: input.guildId,
    type: OverwriteType.Role,
    deny: PermissionFlagsBits.ViewChannel.toString(),
  },
  memberOverwrite(input.botUserId, BOT_ALLOW),
  ...keeperIds.map((id) => memberOverwrite(id, MEMBER_ALLOW)),
];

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
): ChannelLayout => {
  const keeperIds = uniq(input.keeperDiscordUserIds);
  // GM が PL・観戦者を兼ねる場合は GM 側の権限で足りるため除く
  const playerIds = uniq(input.playerDiscordUserIds).filter(
    (id) => !keeperIds.includes(id),
  );
  const spectatorIds = uniq(input.spectatorDiscordUserIds).filter(
    (id) => !keeperIds.includes(id) && !playerIds.includes(id),
  );
  const base = baseOverwrites(input, keeperIds);
  const slotCount = Math.min(
    Math.max(input.playerSlotCount, 0),
    MAX_PLAYER_CHANNELS,
  );

  const channels = input.template.channels.flatMap((channel): ChannelSpec[] => {
    const type =
      channel.kind === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText;
    if (channel.audience === 'per_player') {
      return Array.from({ length: slotCount }, (_, index) => {
        const assigned = playerIds[index] ?? null;
        return {
          name: `${channel.name}${index + 1}`,
          type,
          audience: channel.audience,
          slot: index + 1,
          assignedDiscordUserId: assigned,
          permissionOverwrites: isNil(assigned)
            ? base
            : [...base, memberOverwrite(assigned, MEMBER_ALLOW)],
        };
      });
    }
    const viewers =
      channel.audience === 'members'
        ? [...playerIds, ...spectatorIds]
        : playerIds;
    return [
      {
        name: channel.name,
        type,
        audience: channel.audience,
        slot: null,
        assignedDiscordUserId: null,
        permissionOverwrites: [
          ...base,
          ...viewers.map((id) => memberOverwrite(id, MEMBER_ALLOW)),
        ],
      },
    ];
  });

  return {
    categoryName: formatCategoryName(input.sessionName, input.scheduleStarts),
    categoryOverwrites: base,
    channels,
  };
};

export type { ChannelLayout, ChannelLayoutInput, ChannelSpec };
