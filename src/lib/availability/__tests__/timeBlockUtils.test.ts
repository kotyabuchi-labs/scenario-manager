import { describe, expect, it, vi } from 'vitest';

import {
  calcTotalTimeBlockMinutes,
  clipToFutureTimeBlocks,
  formatMinutesLabel,
  getUpcomingTimeBlocks,
  hasThirtyMinuteBoundary,
  isOverlappingTimeBlock,
  isSameTimeBlock,
  normalizeToThirtyMinutes,
} from '../timeBlockUtils';

describe('timeBlockUtils', () => {
  it('30分境界を判定できる', () => {
    expect(hasThirtyMinuteBoundary('2026-03-01T12:00:00.000Z')).toBe(true);
    expect(hasThirtyMinuteBoundary('2026-03-01T12:30:00.000Z')).toBe(true);
    expect(hasThirtyMinuteBoundary('2026-03-01T12:15:00.000Z')).toBe(false);
  });

  it('30分単位に正規化できる', () => {
    expect(normalizeToThirtyMinutes('2026-03-01T12:14:00.000Z', 'floor')).toBe(
      '2026-03-01T12:00:00.000Z',
    );
    expect(normalizeToThirtyMinutes('2026-03-01T12:14:00.000Z', 'ceil')).toBe(
      '2026-03-01T12:30:00.000Z',
    );
  });

  it('枠の完全一致・重複判定ができる', () => {
    const a = {
      startAt: '2026-03-01T12:00:00.000Z',
      endAt: '2026-03-01T14:00:00.000Z',
    };
    const b = {
      startAt: '2026-03-01T12:00:00.000Z',
      endAt: '2026-03-01T14:00:00.000Z',
    };
    const c = {
      startAt: '2026-03-01T13:00:00.000Z',
      endAt: '2026-03-01T15:00:00.000Z',
    };
    const d = {
      startAt: '2026-03-01T14:00:00.000Z',
      endAt: '2026-03-01T15:00:00.000Z',
    };

    expect(isSameTimeBlock(a, b)).toBe(true);
    // DB が返す書き方（+00:00）でも、同じ時刻なら同じ枠とみなす
    const fromDb = {
      startAt: a.startAt.replace('.000Z', '+00:00'),
      endAt: a.endAt.replace('.000Z', '+00:00'),
    };
    expect(isSameTimeBlock(a, fromDb)).toBe(true);
    expect(isSameTimeBlock(d, fromDb)).toBe(false);
    expect(isOverlappingTimeBlock(a, c)).toBe(true);
    expect(isOverlappingTimeBlock(a, d)).toBe(false);
  });

  it('合計時間を計算できる', () => {
    const slot1 = {
      startAt: '2026-03-01T12:00:00.000Z',
      endAt: '2026-03-01T14:00:00.000Z',
    };
    const slot2 = {
      startAt: '2026-03-01T18:00:00.000Z',
      endAt: '2026-03-01T21:00:00.000Z',
    };

    expect(calcTotalTimeBlockMinutes([slot1, slot2])).toBe(300);
  });
});

describe('formatMinutesLabel', () => {
  it('分のみの場合は「N分」と表示する', () => {
    expect(formatMinutesLabel(30)).toBe('30分');
  });

  it('時間のみの場合は「N時間」と表示する', () => {
    expect(formatMinutesLabel(120)).toBe('2時間');
  });

  it('時間と分がある場合は「N時間M分」と表示する', () => {
    expect(formatMinutesLabel(90)).toBe('1時間30分');
  });

  it('0分の場合は「0分」と表示する', () => {
    expect(formatMinutesLabel(0)).toBe('0分');
  });

  it('負の値は0分として扱う', () => {
    expect(formatMinutesLabel(-10)).toBe('0分');
  });

  it('小数は切り捨てる', () => {
    expect(formatMinutesLabel(90.7)).toBe('1時間30分');
  });

  it('終わった時間帯を除き、途中のものは次の30分の区切りから使えるようにする', () => {
    vi.useFakeTimers({ now: new Date('2026-03-01T12:10:00.000Z') });
    try {
      const block = (startAt: string, endAt: string) => ({
        startAt: `2026-03-01T${startAt}:00.000Z`,
        endAt: `2026-03-01T${endAt}:00.000Z`,
      });
      const ended = block('10:00', '12:00');
      const almostEnded = block('10:00', '12:30');
      const started = block('11:00', '14:00');
      const later = block('15:00', '18:00');
      const all = [ended, almostEnded, started, later];

      expect(getUpcomingTimeBlocks(all)).toEqual([almostEnded, started, later]);
      expect(clipToFutureTimeBlocks(all)).toEqual([
        block('12:30', '14:00'),
        later,
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});
