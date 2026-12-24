import type { StartFailure } from '../environmentStartFailure';

/** レジストリの上限超過でDBのイメージを取得できなかった起動の失敗。 */
export const rateLimitedStartFailure: StartFailure = {
  step: 'database',
  reason: 'image-pull',
  detail: 'rate-limited',
  services: ['db'],
  pullRetries: 2,
};
