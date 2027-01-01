import type { FEEDBACK_IMAGE_TYPES } from './feedbackImageRules';

export const FEEDBACK_SCREENSHOT_PREFIX = 'feedback-screenshots/';
const SCREENSHOT_KEY_PATTERN =
  /^feedback-screenshots\/\d+-[0-9a-f-]{36}\.(png|jpg|webp)$/;

export const FEEDBACK_SCREENSHOT_EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const satisfies Record<(typeof FEEDBACK_IMAGE_TYPES)[number], string>;

export const FEEDBACK_SCREENSHOT_MAX_SIZE = 5 * 1024 * 1024;

/** スクリーンショットの保存先で使うキーの形式かを確かめる。 */
export const isScreenshotKey = (key: string): boolean =>
  SCREENSHOT_KEY_PATTERN.test(key);
