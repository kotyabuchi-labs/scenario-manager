import { tz } from '@date-fns/tz';

export const JST_TIME_ZONE = 'Asia/Tokyo';

/** date-fns の関数の最後に渡し、端末のタイムゾーンによらず日本時間で計算・表示させる。 */
export const jst = { in: tz(JST_TIME_ZONE) } as const;
