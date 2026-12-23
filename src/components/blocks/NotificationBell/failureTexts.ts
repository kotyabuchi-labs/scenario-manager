import type { SummaryFailure } from './useNotificationSummary';

/** 通知を確認できないときの文言。ベルの名前とパネルの表示をそろえるため、1か所に置く。 */
export const FAILURE_TEXTS = {
  initial: {
    /** ベルのアクセシブル名に添える（「通知（…）」） */
    label: '確認できませんでした',
    message: '通知を確認できませんでした',
    retrying: '通知を確認しています',
  },
  refresh: {
    label: '最新の通知を確認できませんでした',
    message: '最新の通知を確認できませんでした',
    retrying: '最新の通知を確認しています',
  },
} as const satisfies Record<
  SummaryFailure,
  { label: string; message: string; retrying: string }
>;
