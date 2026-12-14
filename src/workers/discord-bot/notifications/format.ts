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

/** 日本時間の日付（YYYY-MM-DD）。1日1回のリマインドのキーに使う */
export const toJstDateKey = (date: Date): string =>
  jstDateFormatter.format(date);

/** 日本時間の時（0-23） */
export const toJstHour = (date: Date): number =>
  Number(jstHourFormatter.format(date));

/** 通知文に載せる日本時間の日時（例: 12/19(土) 20:00） */
export const toJstDisplay = (date: Date): string =>
  jstDisplayFormatter.format(date);

/** Discord の文字数制限に収まるよう切り詰める */
export const truncate = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`;
