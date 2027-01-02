import { fromEpochMs } from '@/lib/dateTime';

const JST_TIME_ZONE = 'Asia/Tokyo';

const jstDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: JST_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const jstHourFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: JST_TIME_ZONE,
  hour: 'numeric',
  hourCycle: 'h23',
});

const jstDisplayFormatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone: JST_TIME_ZONE,
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

const jstMonthDayFormatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone: JST_TIME_ZONE,
  month: 'long',
  day: 'numeric',
});

const jstLongDateFormatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone: JST_TIME_ZONE,
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const jstTimeFormatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone: JST_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
});

/** 日本時間の日付（YYYY-MM-DD）。1日1回のリマインドのキーに使う */
export const toJstDateKey = (date: Date): string =>
  jstDateFormatter.format(date);

/** 日本時間の日付（例: 12月5日）。今年でなければ年も付ける */
export const toJstShortDate = (date: Date, now: Date): string => {
  const isThisYear =
    toJstDateKey(date).slice(0, 4) === toJstDateKey(now).slice(0, 4);
  return (isThisYear ? jstMonthDayFormatter : jstLongDateFormatter).format(
    date,
  );
};

/** 日本時間の時（0-23） */
export const toJstHour = (date: Date): number =>
  Number(jstHourFormatter.format(date));

/** 通知文に載せる日本時間の日時（例: 12/19(土) 20:00） */
export const toJstDisplay = (date: Date): string =>
  jstDisplayFormatter.format(date);

/**
 * 通知に載せる日本時間の時間帯（例: 12/19(土) 20:00〜23:30）。
 * 翌日の0時に終わるなら 24:00、それ以外で日をまたぐなら終了の日付も出す
 */
export const toJstDisplayRange = (startAt: Date, endAt: Date): string => {
  const start = toJstDisplay(startAt);
  const startDay = toJstDateKey(startAt);
  if (toJstDateKey(endAt) === startDay)
    return `${start}〜${jstTimeFormatter.format(endAt)}`;
  // 終了の直前がまだ開始日なら、開始日の終わりちょうどに終わる
  if (toJstDateKey(fromEpochMs(endAt.getTime() - 1)) === startDay)
    return `${start}〜24:00`;
  return `${start}〜${toJstDisplay(endAt)}`;
};

/**
 * Discord の装飾・リンク・メンションの記号を、文字のまま表示されるようにする。
 * 見出しと箇条書きの記号は先頭でだけ、コロンは URL でだけ働くので、ほかの場所では触らない
 */
export const escapeMarkdown = (text: string): string =>
  text.replace(/[\\*_~`|<>[\]()]|^[#-]|:(?=\/\/)/g, '\\$&');

/** Discord の文字数制限に収まるよう切り詰める */
export const truncate = (text: string, max: number): string =>
  text.length <= max
    ? text
    : // 絵文字の途中で切れたら、残った半分を除く
      `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '')}…`;
