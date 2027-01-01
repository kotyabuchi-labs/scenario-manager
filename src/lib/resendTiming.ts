/** 送った操作の応答が途切れたときに、送り直すまで待つ時間。並んでいる数だけ送り直す */
export const RESEND_DELAYS_MS = [1_000, 3_000] as const;

/** 応答が途切れてから、結果を待つ長さの上限 */
export const RESEND_LIMIT_MS = 10_000;
