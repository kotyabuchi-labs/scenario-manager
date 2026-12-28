import { format } from 'date-fns';
import { millisecondsInDay } from 'date-fns/constants';
import { isNil } from 'ramda';

import { jst } from './jst';

/*
 * 日時の読み取りは、このファイルの関数だけで行う（ほかでの new Date(値)・Date.parse は biome-plugins/no-raw-date-parsing.grit が止める）。
 * 時差の無い日時の文字列は、実行した環境の時刻として読まれる。本番のサーバーは UTC、手元の PC は日本時間なので、
 * そのまま new Date に渡すと、手元では正しく見えて本番でだけ 9 時間ずれる。
 */

/**
 * 日時の文字列の末尾に、UTC との時差（Z や +09:00）が付いているかを返す。
 * E2E の台帳の抽出器が追える書き方にするため、正規表現の test ではなく match を使う。
 */
const hasUtcOffset = (timestamp: string) =>
  !isNil(timestamp.match(/(?:Z|[+-]\d{2}:?\d{2})$/i));

/** 時差の無い DB の日時は UTC として扱う。 */
export const withUtcOffsetFallback = (timestamp: string) =>
  hasUtcOffset(timestamp) ? timestamp : `${timestamp}Z`;

/**
 * DB や API の日時を読む。時差の付いた日時はその時差のとおりに、時差の無い日時と日付だけの値は UTC として読む。
 * 読めない値は Invalid Date になる。
 */
export const parseTimestamp = (value: string): Date =>
  new Date(
    isNil(value.match(/^\d{4}-\d{2}-\d{2}$/))
      ? withUtcOffsetFallback(value)
      : value,
  );

/**
 * 入力欄（datetime-local）の値を日本時間の日時として読む。読めない値は Invalid Date になる。
 * 時差の付いた日時は、その時差のとおりに読む。
 */
export const parseJstInput = (value: string): Date =>
  new Date(hasUtcOffset(value) ? value : `${value}+09:00`);

/** 日時を入力欄（datetime-local）の値にする。端末のタイムゾーンによらず日本時間で表す。 */
export const toJstInput = (date: Date): string =>
  format(date, "yyyy-MM-dd'T'HH:mm", jst);

/** 日本時間の日付（YYYY-MM-DD）が始まる瞬間を、DB の日時と比べられる ISO 形式で返す。 */
export const getTokyoDayStart = (date: string) =>
  parseJstInput(`${date}T00:00:00`).toISOString();

/**
 * 日付（YYYY-MM-DD）を、暦の計算のために UTC の 0 時として読む。getUTC… で年月日を取り出して使う。
 * その日が始まる瞬間が要るときは、getTokyoDayStart を使う。
 */
export const parseCalendarDate = (date: string): Date =>
  new Date(`${date}T00:00:00Z`);

/** 実在する日付の YYYY-MM-DD かを返す。 */
export const isCalendarDate = (value: string): boolean => {
  if (isNil(value.match(/^\d{4}-\d{2}-\d{2}$/))) return false;
  const date = parseCalendarDate(value);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

/** 日付（YYYY-MM-DD）の from から to までの日数を返す。 */
export const countCalendarDays = (from: string, to: string): number =>
  (parseCalendarDate(to).getTime() - parseCalendarDate(from).getTime()) /
  millisecondsInDay;

/** エポックミリ秒（getTime() などの計算結果）を日時にする。文字列は型で受け付けない。 */
export const fromEpochMs = (epochMs: number): Date => new Date(epochMs);
