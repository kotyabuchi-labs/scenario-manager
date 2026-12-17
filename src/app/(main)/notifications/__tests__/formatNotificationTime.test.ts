import { describe, expect, it } from 'vitest';

import { formatNotificationTime } from '../formatNotificationTime';

// 日本時間 2026-12-14 00:30（UTC ではまだ 12-13）
const now = new Date('2026-12-13T15:30:00Z');

describe('通知の時刻の表示', () => {
  it('日本時間で今日の通知は時刻だけを出す', () => {
    // 日本時間 2026-12-14 00:05
    expect(formatNotificationTime('2026-12-13T15:05:00Z', now)).toBe('0:05');
  });

  it('日本時間で昨日の通知は「昨日」と時刻を出す', () => {
    // 日本時間 2026-12-13 21:40
    expect(formatNotificationTime('2026-12-13T12:40:00Z', now)).toBe(
      '昨日 21:40',
    );
  });

  it('それより前の通知は月日を出す', () => {
    // 日本時間 2026-12-12 23:59
    expect(formatNotificationTime('2026-12-12T14:59:00Z', now)).toBe(
      '12月12日',
    );
  });
});
