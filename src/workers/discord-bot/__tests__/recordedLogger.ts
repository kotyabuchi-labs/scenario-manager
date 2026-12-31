import { vi } from 'vitest';

/** 残したログ（error と warn）。文言に値を埋め込んだ文字列を受け取る */
export const log = vi.fn();

const record = (text: readonly string[], ...values: unknown[]) =>
  log(String.raw({ raw: text }, ...values));

/** `vi.mock('@/lib/logger', …)` で、ロガーの代わりにする */
export const recordedLogger = {
  setupLogger: async () => {},
  getAppLogger: () => ({ error: record, warn: record, info: () => {} }),
};
