/** 通知の画面とベルの isolated の case で使う fixture。受け手（applicant）と、通知を作ったキーパーの2人。 */
export const NOTIFICATION_INBOX_FIXTURE = 'notification-inbox';
export const NOTIFICATION_INBOX_ROLES = ['applicant', 'keeper-only'];

/** case ごとの期待値。テストの申告ではなく、この表で照合する。 */
type NotificationInboxCaseDefinition = {
  /** 台帳の execution の variant。 */
  variant: string;
  /** 流す構成。省くと両方。PC だけ・スマホだけの case は、spec に e2e/projectTags.ts の印も付ける */
  projects?: readonly ('chromium' | 'mobile-chrome')[];
};

// 台帳と実登録を同時に減らしても、受入済みの条件を削減しない。isolated の通知の case を足す Step で行を足す。
export const NOTIFICATION_INBOX_CASES: Readonly<
  Record<string, NotificationInboxCaseDefinition>
> = {
  // 行を押して移ったあとに開き直しても既読のまま（notifications.list.open-marks-read-persists）
  'notifications-open-marks-read-persists': { variant: 'recipient' },
  // 画面を開いたあとに届いた通知が、別の画面へ移るとベルに出る（notifications.bell.count-on-navigation）
  'notification-bell-count-on-navigation': { variant: 'recipient' },
  // パネルの「すべて既読にする」が再読み込みのあとも残る（notifications.bell.mark-all-read-persists）
  // パネルは PC の幅だけで出す
  'notification-bell-mark-all-read-persists': {
    variant: 'recipient',
    projects: ['chromium'],
  },
  // 通知が6件以上あると、パネルには新しい順に5件だけが並ぶ（notifications.bell.panel-latest-five）
  'notification-bell-panel-latest-five': {
    variant: 'recipient',
    projects: ['chromium'],
  },
  // アプリ設定で切り替えた Discord DM通知が、開き直しても残る（settings.dm.persists）
  'settings-dm-persists': { variant: 'recipient' },
  // プッシュ通知のオン・オフが、切り替えたブラウザだけに残る（settings.push.per-browser・settings.push.persists）
  'settings-push-per-browser': { variant: 'recipient' },
  // プッシュ通知の種類の設定が、開き直しても、別のブラウザでも残る（settings.push.kind-persists）
  'settings-push-kind-persists': { variant: 'recipient' },
  // 届いた OS の通知から、対象の画面を開く（settings.push.icon・settings.push.open）
  'push-receive-open': { variant: 'recipient' },
  // 見ている間に届いた通知は、ヘッダーの件数にだけ出る（settings.push.while-viewing）
  'push-receive-while-viewing': { variant: 'recipient' },
  // 自分のログインだけを消すので、共有のログイン状態を使わずに確かめる（profile.account.logout）
  'settings-logout': { variant: 'recipient' },
  // ヘッダーのユーザーメニューは PC の幅だけで出す
  'header-logout': { variant: 'recipient', projects: ['chromium'] },
  // ユーザーIDを変えたあと、新しい URL で開き、古い URL は見つからない画面になる（users.url.renamed-not-found）
  // 利用者を変えるので、共有のログイン状態を使わずに確かめる
  'user-page-renamed-url': { variant: 'recipient' },
  // DM通知の確認は、次のDiscordのログインで出て、どちらで答えても再ログインで出ない（auth.dm.existing-prompt など）
  'dm-prompt-accept': { variant: 'recipient' },
  'dm-prompt-decline': { variant: 'recipient' },
  // 別のタブでログアウトしてから答えると、保存しなかったと知らせる（auth.dm.existing-viewer-changed）
  'dm-prompt-signed-out': { variant: 'recipient' },
  // Vite + Hono に移した画面が、ログインしている人の外枠で開き、移していない画面とも行き来できる
  'service-pages-viewer': { variant: 'recipient' },
  // 退会したあとの、本人のブラウザーと、ログインしたままだった別のブラウザー（settings.withdrawal.done など）
  'settings-withdrawal': { variant: 'recipient' },
};

/** 表にある case の定義を返す。Object の既定の名前（constructor など）を case と取り違えない。 */
export const notificationInboxCase = (caseId: string) =>
  Object.hasOwn(NOTIFICATION_INBOX_CASES, caseId)
    ? NOTIFICATION_INBOX_CASES[caseId]
    : undefined;
