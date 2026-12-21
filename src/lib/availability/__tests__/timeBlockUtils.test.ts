import { describe, expect, it } from 'vitest';

import {
  calcTotalTimeBlockMinutes,
  formatMinutesLabel,
  hasThirtyMinuteBoundary,
  isOverlappingTimeBlock,
  isSameTimeBlock,
  normalizeToThirtyMinutes,
  toggleExactTimeBlock,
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
    expect(isOverlappingTimeBlock(a, c)).toBe(true);
    expect(isOverlappingTimeBlock(a, d)).toBe(false);
  });

  it('完全一致でトグルし、合計時間を計算できる', () => {
    const slot1 = {
      startAt: '2026-03-01T12:00:00.000Z',
      endAt: '2026-03-01T14:00:00.000Z',
    };
    const slot2 = {
      startAt: '2026-03-01T18:00:00.000Z',
      endAt: '2026-03-01T21:00:00.000Z',
    };

    const added = toggleExactTimeBlock([slot1], slot2);
    expect(added).toHaveLength(2);
    expect(calcTotalTimeBlockMinutes(added)).toBe(300);

    const removed = toggleExactTimeBlock(added, slot1);
    expect(removed).toEqual([slot2]);
    expect(calcTotalTimeBlockMinutes(removed)).toBe(180);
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
});
