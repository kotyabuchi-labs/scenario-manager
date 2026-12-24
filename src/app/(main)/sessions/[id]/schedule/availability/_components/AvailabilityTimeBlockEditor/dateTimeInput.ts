import { format, parseISO } from 'date-fns';

import { jst } from '@/lib/jst';

/** 日時を入力欄（datetime-local）の値にする。端末のタイムゾーンによらず日本時間で表す。 */
export const toInputValue = (date: Date): string =>
  format(date, "yyyy-MM-dd'T'HH:mm", jst);

/** 入力欄の値を日本時間の日時として読む。読めない値は Invalid Date になる。 */
export const parseInputValue = (value: string): Date => parseISO(value, jst);
