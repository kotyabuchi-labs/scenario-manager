import { describe, expect, it } from 'vitest';

import { formatSeatLabel, getRecruitmentDate } from './recruitmentCard';

describe('募集カードの表示用ラベル', () => {
  it('空席があるときは残り席と定員を表示する', () => {
    expect(formatSeatLabel(2, 4)).toEqual({
      status: '残り2席',
      capacity: '/ 4人',
    });
  });

  it('満席、定員なし、残り席が不明な状態を区別する', () => {
    expect(formatSeatLabel(0, 4)).toEqual({ status: '満席' });
    expect(formatSeatLabel(null, null)).toEqual({ status: '定員なし' });
    expect(formatSeatLabel(0, 0)).toEqual({ status: '定員なし' });
    expect(formatSeatLabel(null, 4)).toEqual({ status: '定員 4人' });
  });

  it('最初の日程ブロックを優先して日本時間の日付を求める', () => {
    expect(
      getRecruitmentDate(
        [
          { startAt: '2026-12-12T15:00:00Z', endAt: '2026-12-12T19:00:00Z' },
          { startAt: '2026-12-20T06:00:00Z', endAt: '2026-12-20T10:00:00Z' },
        ],
        '2026-12-19',
      ),
    ).toBe('2026-12-13');
  });

  it('日程ブロックが無ければ一覧の日付を使い、両方が無ければ未定になる', () => {
    const date = '2026-12-13';
    expect(getRecruitmentDate(undefined, '2026-12-13')).toBe(date);
    expect(getRecruitmentDate([], '2026-12-13T00:00:00+09:00')).toBe(date);
    expect(getRecruitmentDate([], '2026-12-12T15:30:00+00:00')).toBe(date);
    expect(getRecruitmentDate([], null)).toBeNull();
  });
});
