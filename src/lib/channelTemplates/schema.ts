import { z } from 'zod';

import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';

/** Discord のチャンネル名の上限 */
export const CHANNEL_NAME_MAX_LENGTH = 100;
export const TEMPLATE_NAME_MAX_LENGTH = 50;
/** 1人が保存できるテンプレートの数。DB のトリガーも同じ数で止める */
export const MAX_TEMPLATES_PER_USER = 20;
/** テンプレートに入れられるチャンネルの種類の数 */
export const MAX_TEMPLATE_CHANNELS = 20;
/** 1回で作れるチャンネルの数。Bot が1回の処理で外部を呼べる回数（50回）から、作成のほかに使う分を引いた値 */
export const MAX_CREATED_CHANNELS = 25;

/** テンプレートの1行 */
export const templateChannelSchema = z
  .object({
    /** per_player では番号の前に付ける名前（「PC」→ PC1, PC2 ...） */
    name: z.string().trim().min(1, 'チャンネルの名前を入力してください'),
    kind: z.enum(['text', 'voice']),
    /**
     * 進行役のほかにチャンネルを見られる人
     * - members: プレイヤー全員と観戦者
     * - players: プレイヤー全員
     * - per_player: 番号ごとに1つ作り、その番号の担当のプレイヤーだけ
     * - slots: 選んだ番号の担当のプレイヤーだけ
     */
    audience: z.enum(['members', 'players', 'per_player', 'slots']),
    /** 進行役のほかは閲覧だけにする */
    readOnly: z.boolean(),
    /** slots で選んだ番号 */
    slots: z.array(z.number().int().min(1).max(MAX_PLAYER_SLOTS)),
  })
  .refine(
    ({ name, audience }) =>
      name.length + (audience === 'per_player' ? 1 : 0) <=
      CHANNEL_NAME_MAX_LENGTH,
    {
      path: ['name'],
      message: `名前は番号を含めて${CHANNEL_NAME_MAX_LENGTH}文字までです`,
    },
  )
  .refine(({ audience, readOnly }) => audience !== 'members' || !readOnly, {
    path: ['readOnly'],
    message: '観戦者も入るチャンネルは閲覧だけにできません',
  })
  .refine(({ audience, slots }) => audience !== 'slots' || slots.length > 0, {
    path: ['slots'],
    message: '対象のPCを1つ以上選んでください',
  });

export type TemplateChannel = z.infer<typeof templateChannelSchema>;

/** その人数のプレイヤーで作られるチャンネルの数 */
export const countCreatedChannels = (
  channels: Pick<TemplateChannel, 'audience'>[],
  playerSlotCount: number,
): number =>
  channels.reduce(
    (total, { audience }) =>
      total + (audience === 'per_player' ? playerSlotCount : 1),
    0,
  );

export const templateChannelsSchema = z
  .array(templateChannelSchema)
  .min(1, 'チャンネルを1つ以上入れてください')
  .max(
    MAX_TEMPLATE_CHANNELS,
    `チャンネルは${MAX_TEMPLATE_CHANNELS}種類までです`,
  )
  .refine((channels) => channels.some(({ kind }) => kind === 'text'), {
    message: 'テキストチャンネルを1つ以上入れてください',
  })
  .refine(
    (channels) =>
      countCreatedChannels(channels, MAX_PLAYER_SLOTS) <= MAX_CREATED_CHANNELS,
    { message: '作られるチャンネルが多すぎます' },
  );

export const channelTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'テンプレートの名前を入力してください')
    .max(
      TEMPLATE_NAME_MAX_LENGTH,
      `テンプレートの名前は${TEMPLATE_NAME_MAX_LENGTH}文字までです`,
    ),
  channels: templateChannelsSchema,
});

export type ChannelTemplate = z.infer<typeof channelTemplateSchema>;
