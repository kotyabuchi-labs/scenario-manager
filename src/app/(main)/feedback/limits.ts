// 件数を変えるときは、DB のトリガー（limit_feedback_posts・limit_feedback_comments）も同じ値にする

/** 日本時間の1日に送れる投稿の数 */
export const POSTS_PER_DAY = 10;
/** 直近1時間に書けるコメントの数 */
export const COMMENTS_PER_HOUR = 20;

export const POST_LIMIT_MESSAGE = `フィードバックを送れるのは1日${POSTS_PER_DAY}件までです。明日また送れます。`;
export const COMMENT_LIMIT_MESSAGE = `コメントを送れるのは1時間に${COMMENTS_PER_HOUR}件までです。1時間たつと、また送れます。`;
/** 直前の投稿とほぼ同じ内容の投稿を、DB のトリガーが断ったとき */
export const DUPLICATE_POST_MESSAGE = '直前の投稿とほぼ同じ内容です。';
