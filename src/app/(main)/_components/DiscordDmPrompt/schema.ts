import { z } from 'zod';

/** DM通知の確認への回答。viewerId は、確認を表示したときの利用者。 */
export const discordDmAnswerSchema = z.object({
  viewerId: z.string().min(1),
  enabled: z.boolean(),
});

export type DiscordDmAnswer = z.infer<typeof discordDmAnswerSchema>;

export const DISCORD_DM_ANSWER_FAILURE_MESSAGES = {
  'already-answered':
    '別の画面ですでに回答済みのため、保存しませんでした。いまの設定は、アプリ設定の「Discord DM通知」で確認・変更できます',
  'viewer-changed': 'ログインの状態が変わったため、保存しませんでした',
  failed: '回答を保存できませんでした。もう一度お試しください',
} as const;

/** 応答が届かず、保存できたかどうかが分からないときの文。 */
export const DISCORD_DM_ANSWER_UNCONFIRMED_MESSAGE =
  '回答を保存できたか確認できませんでした。もう一度試しても直らないときは、ページを再読み込みしてください';

/**
 * 回答を保存できなかった理由。画面の動きが理由ごとに変わる。
 * already-answered と viewer-changed はもう答えられないので閉じられるようにし（閉じたあとに画面をいまの状態に合わせる）、failed は再試行を促す。
 */
type DiscordDmAnswerFailureReason =
  keyof typeof DISCORD_DM_ANSWER_FAILURE_MESSAGES;

/** Server Action が Error を返すと本番では文言が画面に届かないので、素のオブジェクトにする。 */
type DiscordDmAnswerFailure = {
  reason: DiscordDmAnswerFailureReason;
  message: string;
};

export type { DiscordDmAnswerFailure };
