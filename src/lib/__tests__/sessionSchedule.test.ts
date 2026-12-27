import { describe, expect, it } from 'vitest';

import {
  formatSessionDate,
  formatSessionDateLong,
  formatSessionTime,
  getConfirmedTimeBlocks,
  getTokyoDayStart,
  toSessionSchedule,
} from '../sessionSchedule';

describe('セッション日程表示', () => {
  it('絶対時刻をJSTに変換し、日跨ぎを表示する', () => {
    const rows = toSessionSchedule(
      [{ startAt: '2026-11-01T14:00:00Z', endAt: '2026-11-01T16:00:00Z' }],
      null,
    );
    expect(rows).toEqual([
      {
        date: '2026-11-01',
        startTime: '23:00',
        endTime: '01:00',
        endDate: '2026-11-02',
      },
    ]);
    expect(formatSessionDate(rows[0]?.date ?? '')).toBe('11/1(日)');
    expect(rows.map(formatSessionTime)).toEqual(['23:00〜11/2(月) 01:00']);
  });
  it('調整中のセッションに残した遊んだ日は、開催日として使わない', () => {
    const blocks = [
      { startAt: '2026-11-01T14:00:00Z', endAt: '2026-11-01T16:00:00Z' },
    ];
    expect(getConfirmedTimeBlocks('ADJUSTING', blocks)).toEqual([]);
    expect(getConfirmedTimeBlocks('CONFIRMED', blocks)).toEqual(blocks);
  });
  it('要約の時差の無い日時は、DB の UTC の日時として日本時間に直す', () => {
    expect(toSessionSchedule([], '2026-11-03T11:00:00')).toEqual([
      { date: '2026-11-03', startTime: '20:00', endTime: null, endDate: null },
    ]);
    expect(toSessionSchedule([], '2026-11-03T15:30:00')).toEqual([
      { date: '2026-11-04', startTime: '00:30', endTime: null, endDate: null },
    ]);
    expect(toSessionSchedule([], '2026-11-03T11:00:00Z')[0]?.startTime).toBe(
      '20:00',
    );
    expect(toSessionSchedule([], 'invalid')).toEqual([]);
    expect(toSessionSchedule([], '2026-02-30T20:00:00Z')).toEqual([]);
    expect(toSessionSchedule([], '2026-11-03T20:00:99')).toEqual([]);
    expect(toSessionSchedule([], null)).toEqual([]);
  });
  it('日付だけの日程を時刻未定として扱う', () => {
    expect(toSessionSchedule([], '2024-12-07')).toEqual([
      { date: '2024-12-07', startTime: null, endTime: null, endDate: null },
    ]);
    expect(toSessionSchedule([], '2024-02-30')).toEqual([]);
  });
  it('日本時間の日付が始まる瞬間を UTC で返す', () => {
    expect(getTokyoDayStart('2027-01-01')).toBe('2026-12-31T15:00:00.000Z');
  });
  it('JSTに変換した日付を月日と曜日で表示する', () => {
    const [row] = toSessionSchedule([], '2024-12-06T16:00:00Z');

    expect(formatSessionDateLong(row?.date ?? '')).toBe('12月7日（土）');
    expect(formatSessionDateLong('2024-02-30')).toBe('2024-02-30');
  });
  it('片側なしと日付のみを表現する', () => {
    const base = { date: '2026-11-01', endDate: null };
    expect(
      formatSessionTime({ ...base, startTime: '20:00', endTime: '23:00' }),
    ).toBe('20:00〜23:00');
    expect(
      formatSessionTime({ ...base, startTime: '20:00', endTime: null }),
    ).toBe('20:00〜');
    expect(
      formatSessionTime({ ...base, startTime: null, endTime: '18:00' }),
    ).toBe('〜18:00');
    expect(formatSessionTime({ ...base, startTime: null, endTime: null })).toBe(
      '',
    );
  });
});
