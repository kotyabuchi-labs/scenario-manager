import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseJstInput, toJstInput } from '../jstInput';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each([
  'UTC',
  'Asia/Tokyo',
])('日時の入力欄の値（実行環境 %s）', (timeZone) => {
  it('時差の無い値を日本時間として読む', () => {
    vi.stubEnv('TZ', timeZone);

    expect(parseJstInput('2027-01-10T20:00').toISOString()).toBe(
      '2027-01-10T11:00:00.000Z',
    );
    expect(parseJstInput('2027-01-10T08:59:30').toISOString()).toBe(
      '2027-01-09T23:59:30.000Z',
    );
  });

  it('時差の付いた値は、その時差のとおりに読む', () => {
    vi.stubEnv('TZ', timeZone);

    for (const value of ['2027-01-10T11:00:00Z', '2027-01-10T20:00:00+09:00']) {
      expect(parseJstInput(value).toISOString()).toBe(
        '2027-01-10T11:00:00.000Z',
      );
    }
  });

  it('入力の途中の値は Invalid Date になる', () => {
    vi.stubEnv('TZ', timeZone);

    for (const value of ['', '2027-', '2027-01-10']) {
      expect(parseJstInput(value).getTime()).toBeNaN();
    }
  });

  it('日時を日本時間の入力欄の値にする', () => {
    vi.stubEnv('TZ', timeZone);

    expect(toJstInput(new Date('2027-01-10T15:30:00Z'))).toBe(
      '2027-01-11T00:30',
    );
  });
});
