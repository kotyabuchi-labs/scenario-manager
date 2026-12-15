/** 通知の画面とベルの isolated の case で使う fixture。受け手（applicant）と、通知を作ったキーパーの2人。 */
export const NOTIFICATION_INBOX_FIXTURE = 'notification-inbox';
export const NOTIFICATION_INBOX_ROLES = ['applicant', 'keeper-only'];

/** case ごとの期待値。テストの申告ではなく、この表で照合する。 */
type NotificationInboxCaseDefinition = {
  /** 台帳の execution の variant。 */
  variant: string;
};

// 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。isolated の通知の case を足す Step で行を足す。
export const NOTIFICATION_INBOX_CASES: Readonly<
  Record<string, NotificationInboxCaseDefinition>
> = {
  // 行を押して移ったあとに開き直しても既読のまま（notifications.list.open-marks-read-persists）
  'notifications-open-marks-read-persists': { variant: 'recipient' },
};

/** 表にある case の定義を返す。Object の既定の名前（constructor など）を case と取り違えない。 */
export const notificationInboxCase = (caseId: string) =>
  Object.hasOwn(NOTIFICATION_INBOX_CASES, caseId)
    ? NOTIFICATION_INBOX_CASES[caseId]
    : undefined;
