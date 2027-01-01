import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

import type {
  ChannelAccess,
  TemplateChannel,
} from '@/lib/channelTemplates/schema';

const PLAYER_SLOTS = Array.from(
  { length: MAX_PLAYER_SLOTS },
  (_, index) => index + 1,
);

const formatPcs = (slots: number[]) =>
  [...slots]
    .sort((a, b) => a - b)
    .map((slot) => `PC${slot}`)
    .join('・');

/** 並びに出す名前。PL の数だけ作るものは、番号を付けた形で示す */
export const formatChannelName = ({
  name,
  isPerPlayer,
}: Pick<TemplateChannel, 'name' | 'isPerPlayer'>) => {
  if (name.trim() === '') return '名前なし';
  return isPerPlayer ? `${name}1, ${name}2 …` : name;
};

export const ACCESS_NAMES = {
  write: '編集',
  read: '閲覧',
  hidden: '非表示',
} as const satisfies Record<ChannelAccess, string>;

/** GM は、どのチャンネルでもいつも編集できるので、だれにも見せないときだけ示す */
export const KEEPER_ONLY = 'GMのみ';

/** PL にも観戦者にも見せないチャンネルか */
export const isKeeperOnly = ({
  playerAccess,
  spectatorAccess,
}: Pick<TemplateChannel, 'playerAccess' | 'spectatorAccess'>) =>
  playerAccess === 'hidden' && spectatorAccess === 'hidden';

/** チャンネルを見られる人と、できること。できることが無いものは、名前だけを示す */
type AccessLabel = {
  who: string;
  access: Exclude<ChannelAccess, 'hidden'> | null;
};

const listPlayerLabels = (
  { isPerPlayer, playerAccess, target, slots }: TemplateChannel,
  playerCount: number,
): AccessLabel[] => {
  if (playerAccess === 'hidden') return [];
  if (isPerPlayer) return [{ who: '担当のPL', access: playerAccess }];
  if (target === 'all') return [{ who: 'PL全員', access: playerAccess }];
  if (slots.length === 0) return [{ who: 'PC未選択', access: playerAccess }];
  const present = slots.filter((slot) => slot <= playerCount);
  const missing = slots.filter((slot) => slot > playerCount);
  return [
    ...(present.length > 0
      ? [{ who: formatPcs(present), access: playerAccess }]
      : []),
    ...(missing.length > 0
      ? [{ who: `${formatPcs(missing)} 該当なし`, access: null }]
      : []),
  ];
};

/** チャンネルを見られる人の札。人数を渡すと、その人数に届かない番号を「該当なし」にする */
export const listAccessLabels = (
  channel: TemplateChannel,
  playerCount: number = MAX_PLAYER_SLOTS,
): AccessLabel[] => {
  if (isKeeperOnly(channel)) return [{ who: KEEPER_ONLY, access: null }];
  const { spectatorAccess } = channel;
  const labels = listPlayerLabels(channel, playerCount);
  if (spectatorAccess !== 'hidden') {
    labels.push({ who: '観戦者', access: spectatorAccess });
  }
  return labels;
};

type CreatedChannel = {
  name: string;
  kind: TemplateChannel['kind'];
  accessLabels: AccessLabel[];
};

/** テキストチャンネルの名前は、Discord が小文字とハイフンの形に変える */
export const toDiscordName = (kind: TemplateChannel['kind'], name: string) =>
  kind === 'text'
    ? name.trim().toLowerCase().replaceAll(/\s+/g, '-')
    : name.trim();

/** その人数の PL で作られるチャンネルを、作られる順に並べる。テキストの名前は Discord での形にする */
export const listCreatedChannels = (
  channels: TemplateChannel[],
  playerCount: number,
): CreatedChannel[] =>
  channels.flatMap((channel) => {
    const { name, kind, isPerPlayer } = channel;
    if (name.trim() === '') return [];
    if (!isPerPlayer) {
      return [
        {
          name: toDiscordName(kind, name),
          kind,
          accessLabels: listAccessLabels(channel, playerCount),
        },
      ];
    }
    return PLAYER_SLOTS.slice(0, playerCount).map((slot) => ({
      name: toDiscordName(kind, `${name}${slot}`),
      kind,
      accessLabels: listAccessLabels({
        ...channel,
        isPerPlayer: false,
        target: 'slots',
        slots: [slot],
      }),
    }));
  });

export { PLAYER_SLOTS };
export type { AccessLabel };
