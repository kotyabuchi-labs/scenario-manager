import { describe, expect, it } from 'vitest';

import {
  sharedSeedTimestampAtOrAfter,
  sharedSeedTimestampSchema,
} from '../../e2e/fixtures/sharedSeedTimestamp';

describe('共有 seed の DB 作成日時のUTC比較', () => {
  it('ミリ秒未満を切り捨てずに比較する', () => {
    expect(
      sharedSeedTimestampAtOrAfter(
        '2026-11-05T00:00:00.123456+00:00',
        '2026-11-05T00:00:00.123Z',
      ),
    ).toBe(true);
    expect(
      sharedSeedTimestampAtOrAfter(
        '2026-11-05T00:00:00.122999+00:00',
        '2026-11-05T00:00:00.123Z',
      ),
    ).toBe(false);
    expect(
      sharedSeedTimestampAtOrAfter(
        '2026-11-05T00:00:00+00:00',
        '2026-11-05T00:00:00Z',
      ),
    ).toBe(true);
  });

  it('offsetの正負とマイクロ秒境界を保持する', () => {
    expect(
      sharedSeedTimestampAtOrAfter(
        '2026-11-05T09:00:00.123456+09:00',
        '2026-11-05T00:00:00.123456Z',
      ),
    ).toBe(true);
    expect(
      sharedSeedTimestampAtOrAfter(
        '2026-11-04T19:00:00.123455-05:00',
        '2026-11-05T00:00:00.123456Z',
      ),
    ).toBe(false);
    expect(
      sharedSeedTimestampAtOrAfter(
        '2026-11-05T00:00:00.000001+00:00',
        '2026-11-05T00:00:00.000002Z',
      ),
    ).toBe(false);
  });

  it.each([
    '2026-11-05T00:00:00',
    '2026-02-30T00:00:00Z',
    '2026-11-05T00:00:00+25:00',
    '2026-11-05',
    '2026-11-05T24:00:00Z',
    '2026-11-05T00:00:00.1234567Z',
    'invalid',
    '',
  ])('不正日時を拒否し成功判定へ流さない: %s', (value) => {
    expect(sharedSeedTimestampSchema.safeParse(value).success).toBe(false);
    expect(() =>
      sharedSeedTimestampAtOrAfter(value, '2026-11-05T00:00:00Z'),
    ).toThrow();
  });
});
