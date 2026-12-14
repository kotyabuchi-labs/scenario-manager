import { describe, expect, it } from 'vitest';

import {
  canShiftCalendarMonth,
  getCalendarBlockDays,
  getCalendarRange,
  isCalendarMonthInRange,
  parseCalendarMonth,
} from '../calendarRange';

describe('カレンダー期間', () => {
  it('月曜から始まる42日間をJST境界で返す', () => {
    expect(getCalendarRange(2026, 11)).toEqual({
      wallStart: '2026-10-26',
      wallEnd: '2026-12-07',
      instantStart: '2026-10-25T15:00:00.000Z',
      instantEnd: '2026-12-06T15:00:00.000Z',
    });
  });
  it('範囲外の開始と日跨ぎ、終了00:00を扱う', () => {
    const { instantStart, instantEnd } = getCalendarRange(2026, 11);
    expect(
      getCalendarBlockDays(
        '2026-10-25T14:00:00Z',
        '2026-10-27T15:00:00Z',
        instantStart,
        instantEnd,
      ),
    ).toEqual(['2026-10-26', '2026-10-27']);
    expect(
      getCalendarBlockDays(
        instantEnd,
        '2026-12-06T16:00:00Z',
        instantStart,
        instantEnd,
      ),
    ).toEqual([]);
  });
});

describe('カレンダーで扱う年月', () => {
  it('1900年1月から2100年12月までを扱える', () => {
    expect(isCalendarMonthInRange(1900, 1)).toBe(true);
    expect(isCalendarMonthInRange(2100, 12)).toBe(true);
    expect(isCalendarMonthInRange(1899, 12)).toBe(false);
    expect(isCalendarMonthInRange(2101, 1)).toBe(false);
    expect(isCalendarMonthInRange(2026, 13)).toBe(false);
    expect(isCalendarMonthInRange(2026.5, 1)).toBe(false);
  });

  it('YYYY-MM を年と月に分け、不正な値は undefined にする', () => {
    expect(parseCalendarMonth('2026-12')).toEqual({ year: 2026, month: 12 });
    expect(parseCalendarMonth('2026-00')).toBeUndefined();
    expect(parseCalendarMonth('2026-1')).toBeUndefined();
    expect(parseCalendarMonth('2101-01')).toBeUndefined();
    expect(parseCalendarMonth(null)).toBeUndefined();
  });

  it('範囲の端では前後の月へ移れない', () => {
    expect(canShiftCalendarMonth(1900, 1, -1)).toBe(false);
    expect(canShiftCalendarMonth(1900, 1, 1)).toBe(true);
    expect(canShiftCalendarMonth(2100, 12, 1)).toBe(false);
    expect(canShiftCalendarMonth(2026, 12, 1)).toBe(true);
  });
});
