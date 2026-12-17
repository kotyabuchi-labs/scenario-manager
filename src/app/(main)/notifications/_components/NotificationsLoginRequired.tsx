import { LoginRequired } from '@/components/blocks/AuthPrompt';

/** 未ログインで通知の画面を開いたときにログインを案内する。通知は1件も出さない。 */
export const NotificationsLoginRequired = () => (
  <LoginRequired title="通知" message="通知を見るにはログインが必要です" />
);
