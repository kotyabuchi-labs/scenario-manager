export const FEEDBACK_SCREENSHOT_PREFIX = 'feedback-screenshots/';

export const FEEDBACK_SCREENSHOT_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const FEEDBACK_SCREENSHOT_EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const satisfies Record<(typeof FEEDBACK_SCREENSHOT_TYPES)[number], string>;

export const FEEDBACK_SCREENSHOT_MAX_SIZE = 5 * 1024 * 1024;
