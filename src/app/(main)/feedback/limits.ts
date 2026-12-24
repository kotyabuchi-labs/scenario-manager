// 件数を変えるときは、DB のトリガー（limit_feedback_posts・limit_feedback_comments）も同じ値にする

/** 日本時間の1日に送れる投稿の数 */
export const POSTS_PER_DAY = 10;
/** 直近1時間に書けるコメントの数 */
export const COMMENTS_PER_HOUR = 20;

export const POST_LIMIT_MESSAGE = `1日のフィードバック投稿上限（${POSTS_PER_DAY}件）に達しました。明日またお試しください。`;
export const COMMENT_LIMIT_MESSAGE =
  'コメントの投稿上限に達しました。しばらくお待ちください。';

/** 上限を超えた書き込みを DB が断ったか。件数を数えてから保存するまでに、上限に達したときに起きる。 */
export const isLimitExceeded = ({ code }: { code: string }) => code === 'PT429';
