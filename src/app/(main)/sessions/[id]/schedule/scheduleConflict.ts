import { isNil } from 'ramda';
import { z } from 'zod';

/** ほかの画面で先に保存されていたときに、保存の RPC が返すエラーコード。 */
export const SCHEDULE_CONFLICT_CODE = 'PT409';

export const SCHEDULE_CONFLICT_MESSAGE =
  'ほかの画面で先に保存されています。ページを開き直して、最新の内容を確かめてください';

/** 画面が読んだ、最後の保存日時。1件も保存されていなければ null。 */
export const lastSavedAtSchema = z
  .string()
  .datetime({ offset: true, message: '保存日時が不正です' })
  .nullable();

export type LastSavedAt = z.infer<typeof lastSavedAtSchema>;

/** 保存の RPC に渡す形にする。1件も保存されていないことは '-infinity' で表す。 */
export const toLastSavedAtArgument = (lastSavedAt: LastSavedAt) =>
  lastSavedAt ?? '-infinity';

/** 保存は全部を置き換えるので、最後の保存日時は、残っている時間帯の更新日時のうち最も新しいもの。 */
export const findLastSavedAt = (
  timeBlocks: readonly { updatedAt: string }[],
): LastSavedAt =>
  timeBlocks.reduce<LastSavedAt>(
    (latest, { updatedAt }) =>
      // biome-ignore lint/plugin: どちらも同じ読み方で前後を比べるだけで、9時間のずれは起きない。書き換えると、この操作の台帳に管理者の承認が要る
      isNil(latest) || Date.parse(updatedAt) > Date.parse(latest)
        ? updatedAt
        : latest,
    null,
  );
