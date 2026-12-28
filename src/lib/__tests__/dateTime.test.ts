import { describe, expect, it } from 'vitest';

import {
  countCalendarDays,
  getTokyoDayStart,
  isCalendarDate,
  parseCalendarDate,
  parseJstInput,
  parseTimestamp,
  toJstInput,
} from '../dateTime';

// このファイルは UTC と日本時間の両方で流れる（vitest.config.ts の projects）。
describe('DB や API の日時', () => {
  it('時差の無い日時と日付だけの値を UTC として読む', () => {
    for (const value of [
      '2027-01-10T11:00:00',
      '2027-01-10T11:00:00.000',
      '2027-01-10 11:00:00',
    ]) {
      expect(parseTimestamp(value).toISOString()).toBe(
        '2027-01-10T11:00:00.000Z',
      );
    }
    expect(parseTimestamp('2027-01-10').toISOString()).toBe(
      '2027-01-10T00:00:00.000Z',
    );
  });

  it('時差の付いた日時は、その時差のとおりに読む', () => {
    for (const value of [
      '2027-01-10T11:00:00Z',
      '2027-01-10T11:00:00+00:00',
      '2027-01-10T20:00:00+09:00',
    ]) {
      expect(parseTimestamp(value).toISOString()).toBe(
        '2027-01-10T11:00:00.000Z',
      );
    }
  });

  it('読めない値は Invalid Date になる', () => {
    for (const value of ['', '不正な日時', '2027-13-40']) {
      expect(parseTimestamp(value).getTime()).toBeNaN();
    }
  });
});

describe('日時の入力欄の値', () => {
  it('時差の無い値を日本時間として読む', () => {
    expect(parseJstInput('2027-01-10T20:00').toISOString()).toBe(
      '2027-01-10T11:00:00.000Z',
    );
    expect(parseJstInput('2027-01-10T08:59:30').toISOString()).toBe(
      '2027-01-09T23:59:30.000Z',
    );
  });

  it('時差の付いた値は、その時差のとおりに読む', () => {
    for (const value of ['2027-01-10T11:00:00Z', '2027-01-10T20:00:00+09:00']) {
      expect(parseJstInput(value).toISOString()).toBe(
        '2027-01-10T11:00:00.000Z',
      );
    }
  });

  it('入力の途中の値は Invalid Date になる', () => {
    for (const value of ['', '2027-', '2027-01-10']) {
      expect(parseJstInput(value).getTime()).toBeNaN();
    }
  });

  it('日時を日本時間の入力欄の値にする', () => {
    expect(toJstInput(new Date('2027-01-10T15:30:00Z'))).toBe(
      '2027-01-11T00:30',
    );
  });
});

describe('日付', () => {
  it('日本時間の日付が始まる瞬間を UTC で返す', () => {
    expect(getTokyoDayStart('2027-01-01')).toBe('2026-12-31T15:00:00.000Z');
  });

  it('暦の計算のために、日付を UTC の 0 時として読む', () => {
    expect(parseCalendarDate('2027-01-10').toISOString()).toBe(
      '2027-01-10T00:00:00.000Z',
    );
  });

  it('実在する YYYY-MM-DD だけを日付とみなす', () => {
    expect(isCalendarDate('2028-02-29')).toBe(true);
    for (const value of [
      '',
      '2027-02-29',
      '2027-13-01',
      '2027-1-1',
      '2027-01-10T00:00',
    ]) {
      expect(isCalendarDate(value)).toBe(false);
    }
  });

  it('月や年をまたぐ日数を数える', () => {
    expect(countCalendarDays('2026-12-31', '2027-01-01')).toBe(1);
    expect(countCalendarDays('2028-02-28', '2028-03-01')).toBe(2);
    expect(countCalendarDays('2027-01-10', '2027-01-10')).toBe(0);
    expect(countCalendarDays('2027-01-10', '2027-01-08')).toBe(-2);
  });
});
