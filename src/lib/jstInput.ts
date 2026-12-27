import { format } from 'date-fns';

import { jst } from './jst';
import { hasUtcOffset } from './sessionSchedule';

/** 日時を入力欄（datetime-local）の値にする。端末のタイムゾーンによらず日本時間で表す。 */
export const toJstInput = (date: Date): string =>
  format(date, "yyyy-MM-dd'T'HH:mm", jst);

/**
 * 入力欄（datetime-local）の値を日本時間の日時として読む。読めない値は Invalid Date になる。
 * 入力欄の値には時差が付かず、そのまま new Date に渡すと、UTC で動く本番のサーバーでは 9 時間ずれる。
 * 時差の付いた日時は、その時差のとおりに読む。
 */
export const parseJstInput = (value: string): Date =>
  new Date(hasUtcOffset(value) ? value : `${value}+09:00`);
