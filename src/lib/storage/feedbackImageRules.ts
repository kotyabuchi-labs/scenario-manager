/** フィードバックに付けられる画像（スクリーンショットと要素の見た目）の形式 */
export const FEEDBACK_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

/** 要素の見た目の画像の上限 */
export const FEEDBACK_ELEMENT_IMAGE_MAX_SIZE = 500 * 1024;
