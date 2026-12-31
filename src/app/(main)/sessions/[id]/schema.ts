import { z } from 'zod';

import { sessionVisibilitySchema } from '../sessionVisibilitySchema';
import { ADD_PARTICIPANT_USER_REQUIRED_MESSAGE } from './messages';

import { channelTemplatePresetIdSchema } from '@/lib/channelTemplates/presets';
import { MAX_PLAYER_SLOTS } from '@/lib/playerSlots';
import { isValidUlid } from '@/lib/validateUlid';

/** セッションメモのバリデーションスキーマ */
export const sessionMemoSchema = z.object({
  memo: z.string().max(2000, 'メモは2000文字以内で入力してください'),
});

/** セッションメモフォームの値型 */
export type SessionMemoValues = z.infer<typeof sessionMemoSchema>;

/** セッションリンクのバリデーションスキーマ */
export const sessionLinkSchema = z.object({
  linkId: z.string().optional(),
  linkType: z.enum(['DISCORD', 'CCFOLIA', 'OTHER']),
  url: z
    .string()
    .url('有効なURLを入力してください')
    .refine((url) => url.startsWith('http://') || url.startsWith('https://'), {
      message: 'http:// または https:// で始まるURLを入力してください',
    }),
  label: z
    .string()
    .trim()
    .max(100, 'ラベルは100文字以内で入力してください')
    .optional(),
});

/** セッションリンクフォームの値型 */
export type SessionLinkValues = z.infer<typeof sessionLinkSchema>;

/** キャラクターシートのバリデーションスキーマ */
export const characterSheetSchema = z.object({
  url: z
    .string()
    .url('有効なURLを入力してください')
    .refine((url) => url.startsWith('http://') || url.startsWith('https://'), {
      message: 'http:// または https:// で始まるURLを入力してください',
    })
    .or(z.literal('')),
});

/** キャラクターシートフォームの値型 */
export type CharacterSheetValues = z.infer<typeof characterSheetSchema>;

/**
 * キャラシの登録を促した結果（RPC request_character_sheets の戻り値）。
 * SENT: 依頼を送った / ALREADY_REQUESTED_TODAY: 今日はもう送った / NO_PENDING_PLAYERS: 未登録のプレイヤーがいない
 */
export const characterSheetRequestStatusSchema = z.enum([
  'SENT',
  'ALREADY_REQUESTED_TODAY',
  'NO_PENDING_PLAYERS',
]);

export const CHARACTER_SHEET_REQUEST_FAILED_MESSAGE =
  'キャラシの登録を促せませんでした';

export type CharacterSheetRequestStatus = z.infer<
  typeof characterSheetRequestStatusSchema
>;

const participantTypeSchema = z.enum(['KEEPER', 'PLAYER', 'SPECTATOR']);

/** 参加申請のバリデーションスキーマ */
export const participationRequestSchema = z.object({
  participantType: participantTypeSchema,
  applicationMessage: z
    .string()
    .max(200, '一言メッセージは200文字以内で入力してください')
    .optional(),
});

/** 参加申請フォームの値型 */
export type ParticipationRequestValues = z.infer<
  typeof participationRequestSchema
>;

/** セッションキャンセルのバリデーションスキーマ */
export const cancelSessionSchema = z.object({
  reason: z
    .string()
    .max(500, '取り消し理由は500文字以内で入力してください')
    .optional(),
});

/** セッションキャンセルフォームの値型 */
export type CancelSessionValues = z.infer<typeof cancelSessionSchema>;

/** 辞退のバリデーションスキーマ */
export const withdrawSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, '辞退理由を入力してください')
    .max(200, '辞退理由は200文字以内で入力してください'),
});

/** 辞退フォームの値型 */
export type WithdrawValues = z.infer<typeof withdrawSchema>;

/** 参加者を加えるバリデーションスキーマ */
export const addParticipantSchema = z.object({
  userId: z.string().refine(isValidUlid, ADD_PARTICIPANT_USER_REQUIRED_MESSAGE),
  participantType: participantTypeSchema,
});

/** 参加者を加えるフォームの値型 */
export type AddParticipantValues = z.infer<typeof addParticipantSchema>;

/** 主催者が通知に添えるメッセージ（拒否の理由・外すとき）の文字数の上限。notifications の CHECK 制約と同じ */
export const ORGANIZER_MESSAGE_MAX_LENGTH = 200;

/** 主催者が参加者への通知に添える、任意のメッセージ */
const organizerMessageSchema = z
  .string()
  .trim()
  .max(
    ORGANIZER_MESSAGE_MAX_LENGTH,
    `メッセージは${ORGANIZER_MESSAGE_MAX_LENGTH}文字以内で入力してください`,
  );

/** 参加者を外すバリデーションスキーマ */
export const removeParticipantSchema = z.object({
  message: organizerMessageSchema,
});

/** 参加者を外すフォームの値型 */
export type RemoveParticipantValues = z.infer<typeof removeParticipantSchema>;

/** 日程の再調整を始めるバリデーションスキーマ */
export const rescheduleSchema = z.object({
  /** 実際に遊んだ日として残す、開始時刻を過ぎた日程 */
  keptTimeBlockIds: z.array(
    z.string().refine(isValidUlid, '残す日程の指定が不正です'),
  ),
  message: organizerMessageSchema,
});

/** 日程の再調整を始めるフォームの値型 */
export type RescheduleValues = z.infer<typeof rescheduleSchema>;

const playerSlotAssignmentSchema = z.object({
  userId: z.string().refine(isValidUlid, '無効な利用者IDです'),
  slot: z
    .number()
    .int('PC番号は整数で指定してください')
    .min(1, 'PC番号は1以上で指定してください')
    .max(MAX_PLAYER_SLOTS, `PC番号は${MAX_PLAYER_SLOTS}以下で指定してください`),
});

/** 番号を割り当てたプレイヤーと、その番号 */
export type PlayerSlotAssignment = z.infer<typeof playerSlotAssignmentSchema>;

const playerSlotAssignmentsSchema = z
  .array(playerSlotAssignmentSchema)
  .max(MAX_PLAYER_SLOTS, `PC番号は${MAX_PLAYER_SLOTS}人まで割り当てられます`);

/** PC番号の保存のバリデーションスキーマ。未割り当ての人は含めない */
export const playerSlotsSchema = z.object({
  /** 画面で見ていた番号。先に変えられていないかを確かめるのに使う */
  base: playerSlotAssignmentsSchema,
  slots: playerSlotAssignmentsSchema.refine(
    (slots) => new Set(slots.map(({ slot }) => slot)).size === slots.length,
    '同じPC番号を2人に割り当てることはできません',
  ),
});

/** PC番号の保存で送る値 */
export type PlayerSlotsValues = z.infer<typeof playerSlotsSchema>;

/** 選ぶチャンネル構成。既定のテンプレートの ID か、利用者が作ったテンプレートの ID */
export const channelTemplateIdSchema = z.union([
  channelTemplatePresetIdSchema,
  z.string().refine(isValidUlid),
]);

/** 申請取り消しのバリデーションスキーマ */
export const cancelApplicationSchema = z.object({});

/** 申請取り消しフォームの値型 */
export type CancelApplicationValues = z.infer<typeof cancelApplicationSchema>;

/** セッション基本情報のバリデーションスキーマ */
export const sessionBasicInfoSchema = z.object({
  sessionName: z
    .string()
    .min(1, 'セッション名を入力してください')
    .max(100, 'セッション名は100文字以内で入力してください'),
  sessionDescription: z
    .string()
    .min(1, '募集文を入力してください')
    .max(500, '募集文は500文字以内で入力してください'),
  /** 0 は上限なし */
  maxParticipantCount: z
    .number('参加上限の人数を入力してください')
    .int('参加上限は整数で入力してください')
    .min(0, '参加上限は1人以上で入力してください')
    .max(20, '参加上限は20人以下で入力してください'),
  isBeginnerFriendly: z.boolean(),
  visibility: sessionVisibilitySchema,
  scenarioId: z.string().trim().min(1, 'シナリオIDが不正です').nullable(),
});

/** セッション基本情報フォームの値型 */
export type SessionBasicInfoValues = z.infer<typeof sessionBasicInfoSchema>;

/** セッション完了のバリデーションスキーマ */
export const completeSessionSchema = z.object({
  note: z
    .string()
    .max(1000, '完了メモは1000文字以内で入力してください')
    .optional(),
});

/** セッション完了フォームの値型 */
export type CompleteSessionValues = z.infer<typeof completeSessionSchema>;
