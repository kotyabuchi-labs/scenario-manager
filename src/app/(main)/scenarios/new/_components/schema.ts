import { isNil } from 'ramda';
import { z } from 'zod';

import { MAX_PLAYERS, MIN_PLAYERS } from '../../playerLimits';
import {
  MAX_PLAYTIME_HOURS,
  MIN_PLAYTIME_HOURS,
  MINUTES_PER_HOUR,
} from '../../playtimeUnits';

import { HandoutTypes } from '@/db/enum';

// 画像ファイルのバリデーション定数
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
export const SCENARIO_NAME_MAX_LENGTH = 100;
export const SCENARIO_DESCRIPTION_MAX_LENGTH = 2000;

// 画像ファイルのZodスキーマ
const imageFileSchema = z
  .instanceof(File)
  .refine((file) => file.size <= MAX_IMAGE_SIZE, {
    message: '画像サイズは5MB以下にしてください',
  })
  .refine(
    (file) =>
      ALLOWED_IMAGE_TYPES.includes(
        file.type as (typeof ALLOWED_IMAGE_TYPES)[number],
      ),
    {
      message: 'JPEG、PNG、WebP、GIF形式の画像のみ対応しています',
    },
  )
  .optional()
  .nullable();

export const parseOptionalNumber = (value: string | number | undefined) => {
  if (isNil(value) || value === '') return undefined;
  const number = typeof value === 'number' ? value : Number.parseInt(value, 10);
  return Number.isNaN(number) ? undefined : number;
};

// 空文字列をundefinedに変換して数値としてバリデーション
const optionalNumberString = (min: number, max: number, message: string) =>
  z
    .union([z.string(), z.number()])
    .optional()
    .transform(parseOptionalNumber)
    .pipe(z.number().min(min, message).max(max, message).optional());

const blankToUndefined = (value: string | undefined) =>
  value?.trim() ? value : undefined;

export const scenarioFormSchema = z
  .object({
    // 必須フィールド
    name: z
      .string()
      .trim()
      .min(1, 'シナリオ名は必須です')
      .max(
        SCENARIO_NAME_MAX_LENGTH,
        `シナリオ名は${SCENARIO_NAME_MAX_LENGTH}文字以内で入力してください`,
      ),
    scenarioSystemId: z.string().min(1, 'システムを選択してください'),
    handoutType: z.enum(
      [
        HandoutTypes.NONE.value,
        HandoutTypes.PUBLIC.value,
        HandoutTypes.SECRET.value,
      ],
      {
        message: 'ハンドアウト形式を選択してください',
      },
    ),

    // 任意フィールド（文字列は、空文字と空白だけの値をundefinedに変換）
    author: z
      .string()
      .max(100, '作者名は100文字以内で入力してください')
      .optional()
      .transform(blankToUndefined),
    description: z
      .string()
      .max(
        SCENARIO_DESCRIPTION_MAX_LENGTH,
        `概要は${SCENARIO_DESCRIPTION_MAX_LENGTH}文字以内で入力してください`,
      )
      .optional()
      .transform(blankToUndefined),
    // 画像ファイル（アップロード前）
    scenarioImage: imageFileSchema,
    // 画像URL（アップロード後に設定）
    scenarioImageUrl: z
      .string()
      .url('サムネイルURLは有効なURL形式で入力してください')
      .optional()
      .or(z.literal(''))
      .transform((val) => (val === '' ? undefined : val)),
    distributeUrl: z
      .string()
      .url('配布URLは有効なURL形式で入力してください')
      .optional()
      .or(z.literal(''))
      .transform((val) => (val === '' ? undefined : val)),

    // 数値フィールド
    minPlayer: optionalNumberString(
      MIN_PLAYERS,
      MAX_PLAYERS,
      `最小プレイ人数は${MIN_PLAYERS}〜${MAX_PLAYERS}人で入力してください`,
    ),
    maxPlayer: optionalNumberString(
      MIN_PLAYERS,
      MAX_PLAYERS,
      `最大プレイ人数は${MIN_PLAYERS}〜${MAX_PLAYERS}人で入力してください`,
    ),
    // 値は分で受け取り、案内は入力欄と同じ時間で出す
    minPlaytime: optionalNumberString(
      MIN_PLAYTIME_HOURS * MINUTES_PER_HOUR,
      MAX_PLAYTIME_HOURS * MINUTES_PER_HOUR,
      `最小プレイ時間は${MIN_PLAYTIME_HOURS}〜${MAX_PLAYTIME_HOURS}時間で入力してください`,
    ),
    maxPlaytime: optionalNumberString(
      MIN_PLAYTIME_HOURS * MINUTES_PER_HOUR,
      MAX_PLAYTIME_HOURS * MINUTES_PER_HOUR,
      `最大プレイ時間は${MIN_PLAYTIME_HOURS}〜${MAX_PLAYTIME_HOURS}時間で入力してください`,
    ),

    // 配列
    tagIds: z.array(z.string()).default([]),
  })
  .refine(
    (data) => {
      // minPlayer と maxPlayer が両方指定されている場合のみチェック
      if (data.minPlayer !== undefined && data.maxPlayer !== undefined) {
        return data.minPlayer <= data.maxPlayer;
      }
      return true;
    },
    {
      message: '最小プレイ人数は最大プレイ人数以下にしてください',
      path: ['minPlayer'],
    },
  )
  .refine(
    (data) => {
      // minPlaytime と maxPlaytime が両方指定されている場合のみチェック
      if (data.minPlaytime !== undefined && data.maxPlaytime !== undefined) {
        return data.minPlaytime <= data.maxPlaytime;
      }
      return true;
    },
    {
      message: '最小プレイ時間は最大プレイ時間以下にしてください',
      path: ['minPlaytime'],
    },
  );

// 入力型（フォームで使用）
export type ScenarioFormInput = z.input<typeof scenarioFormSchema>;

// 出力型（バリデーション後、Server Actionで使用）
export type ScenarioFormValues = z.output<typeof scenarioFormSchema>;
