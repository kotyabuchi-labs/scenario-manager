import type { RESTPostAPIChannelMessageJSONBody } from 'discord-api-types/v10';

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
/**
 * 新着シナリオとして拾う期間。Cron（10分ごと）が多少止まっても取りこぼさない幅にしつつ、
 * 送信済み確認の候補が膨らみ続けないよう短くする。
 */
export const NEW_SCENARIO_WINDOW_MS = 2 * HOUR_MS;
/** Embed のタイトル・作者名の上限（Discord の仕様） */
export const EMBED_TITLE_MAX_LENGTH = 256;
/**
 * DM に載せる名前の長さの上限。記号のエスケープで2倍に伸びても、
 * Embed のタイトルの上限に収まる長さにする
 */
export const NAME_MAX_LENGTH = 100;
/** メンションで誰かを呼び出さないよう、すべて無効にする */
export const NO_MENTIONS: Pick<
  RESTPostAPIChannelMessageJSONBody,
  'allowed_mentions'
> = { allowed_mentions: { parse: [] } };
