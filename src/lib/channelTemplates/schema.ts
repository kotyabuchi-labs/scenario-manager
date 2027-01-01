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

/** そのチャンネルでできること。hidden なら見えない */
export const channelAccessSchema = z.enum(['write', 'read', 'hidden']);

/** 対象のプレイヤーを番号で選ぶチャンネルか */
export const usesSlots = (channel: {
  isPerPlayer: boolean;
  playerAccess: z.infer<typeof channelAccessSchema>;
  target: 'all' | 'slots';
}): boolean =>
  !channel.isPerPlayer &&
  channel.playerAccess !== 'hidden' &&
  channel.target === 'slots';

/** テンプレートの1行。進行役は、どのチャンネルでも投稿できる */
export const templateChannelSchema = z
  .object({
    /** isPerPlayer では番号の前に付ける名前（「PC」→ PC1, PC2 ...） */
    name: z.string().trim().min(1, 'チャンネルの名前を入力してください'),
    kind: z.enum(['text', 'voice']),
    /** プレイヤーの番号ごとに1つ作る。見られるプレイヤーは、その番号の担当だけ */
    isPerPlayer: z.boolean(),
    playerAccess: channelAccessSchema,
    spectatorAccess: channelAccessSchema,
    /**
     * playerAccess の対象。all はプレイヤー全員、slots は選んだ番号の担当だけ。
     * isPerPlayer と、playerAccess が hidden の間は使わない（戻したときのために選択は残す）
     */
    target: z.enum(['all', 'slots']),
    /** target が slots のときの番号 */
    slots: z.array(z.number().int().min(1).max(MAX_PLAYER_SLOTS)),
  })
  .refine(
    ({ name, isPerPlayer }) =>
      name.length + (isPerPlayer ? 1 : 0) <= CHANNEL_NAME_MAX_LENGTH,
    {
      path: ['name'],
      message: `名前は番号を含めて${CHANNEL_NAME_MAX_LENGTH}文字までです`,
    },
  )
  .refine((channel) => !usesSlots(channel) || channel.slots.length > 0, {
    path: ['slots'],
    message: '対象のPCを1つ以上選んでください',
  });

export type ChannelAccess = z.infer<typeof channelAccessSchema>;
export type TemplateChannel = z.infer<typeof templateChannelSchema>;

/** その人数のプレイヤーで作られるチャンネルの数 */
export const countCreatedChannels = (
  channels: Pick<TemplateChannel, 'isPerPlayer'>[],
  playerSlotCount: number,
): number =>
  channels.reduce(
    (total, { isPerPlayer }) => total + (isPerPlayer ? playerSlotCount : 1),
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
