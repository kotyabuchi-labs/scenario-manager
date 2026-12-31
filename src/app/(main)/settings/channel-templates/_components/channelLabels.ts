import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

import type {
  ChannelTemplate,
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

/** 一覧に出す、チャンネルの種類の数と PL 別のチャンネルの有無 */
export const summarizeTemplate = ({ channels }: ChannelTemplate) => {
  const hasPerPlayer = channels.some(
    ({ audience }) => audience === 'per_player',
  );
  return `${channels.length}種類・PL別${hasPerPlayer ? 'あり' : 'なし'}`;
};

/** 並びに出す名前。PL の数だけ作るものは、番号を付けた形で示す */
export const formatChannelName = ({
  name,
  audience,
}: Pick<TemplateChannel, 'name' | 'audience'>) => {
  if (name.trim() === '') return '名前なし';
  return audience === 'per_player' ? `${name}1, ${name}2 …` : name;
};

/** 並びに出す、対象の人と投稿できるかの札 */
export const listAccessLabels = ({
  audience,
  readOnly,
  slots,
}: Pick<TemplateChannel, 'audience' | 'readOnly' | 'slots'>) => {
  if (audience === 'members') return ['全員'];
  const target = {
    players: 'PL全員',
    per_player: '担当のPL',
    slots: slots.length > 0 ? formatPcs(slots) : 'PC未選択',
  }[audience];
  return [target, readOnly ? '閲覧のみ' : '閲覧・投稿'];
};

type CreatedChannel = {
  name: string;
  kind: TemplateChannel['kind'];
  /** 見られる人と、投稿できるか */
  access: string;
};

const describeAccess = (
  { audience, readOnly, slots }: TemplateChannel,
  playerCount: number,
) => {
  if (audience === 'members') return '全員（観戦者も投稿可）';
  const suffix = readOnly ? '（閲覧のみ）' : '';
  if (audience === 'players') return `GM・PL全員${suffix}`;
  const present = slots.filter((slot) => slot <= playerCount);
  return present.length > 0
    ? `GM・${formatPcs(present)}のPL${suffix}`
    : 'GMのみ（該当するPCなし）';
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
    const { name, kind, audience } = channel;
    if (name.trim() === '') return [];
    if (audience !== 'per_player') {
      return [
        {
          name: toDiscordName(kind, name),
          kind,
          access: describeAccess(channel, playerCount),
        },
      ];
    }
    return PLAYER_SLOTS.slice(0, playerCount).map((slot) => ({
      name: toDiscordName(kind, `${name}${slot}`),
      kind,
      access: describeAccess(
        { ...channel, audience: 'slots', slots: [slot] },
        playerCount,
      ),
    }));
  });

export { PLAYER_SLOTS };
