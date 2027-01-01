/**
 * Bot Worker のバインディング（wrangler secret で設定する）
 */
type DiscordBotEnv = {
  /** Developer Portal の Bot トークン */
  DISCORD_BOT_TOKEN: string;
  /** Developer Portal の Public Key（16進文字列） */
  DISCORD_PUBLIC_KEY: string;
  /** Developer Portal の Application ID */
  DISCORD_APPLICATION_ID: string;
  SUPABASE_URL: string;
  /** 通知に載せるアプリの URL（末尾スラッシュなし）。wrangler vars で設定 */
  APP_BASE_URL: string;
  /** Cron など利用者セッションのない処理で使うため service role を使う */
  SUPABASE_SERVICE_ROLE_KEY: string;
  /** プッシュ通知の送り主を示す秘密鍵。公開鍵は src/lib/webPush/vapidPublicKey.ts */
  VAPID_PRIVATE_KEY: string;
};

export type { DiscordBotEnv };
