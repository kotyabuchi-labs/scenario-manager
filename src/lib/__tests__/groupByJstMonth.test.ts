import { describe, expect, it } from 'vitest';

import { groupByJstMonth } from '../groupByJstMonth';

describe('groupByJstMonth', () => {
  it('最初に現れる月の順番と月内の項目の順番を保つ', () => {
    const first = { id: 'first', date: '2026-11-20' };
    const second = { id: 'second', date: '2026-09-03' };
    const third = { id: 'third', date: '2026-11-01' };

    expect(groupByJstMonth([first, second, third], ({ date }) => date)).toEqual(
      [
        { heading: '2026年11月', items: [first, third] },
        { heading: '2026年9月', items: [second] },
      ],
    );
  });

  it('日付がない項目を開催日未定にまとめる', () => {
    expect(
      groupByJstMonth([null, '2026-11-01', undefined], (date) => date),
    ).toEqual([
      { heading: '開催日未定', items: [null, undefined] },
      { heading: '2026年11月', items: ['2026-11-01'] },
    ]);
  });

  it('年をまたいだ日付を別の年月にまとめる', () => {
    expect(
      groupByJstMonth(['2026-12-31', '2027-01-01'], (date) => date),
    ).toEqual([
      { heading: '2026年12月', items: ['2026-12-31'] },
      { heading: '2027年1月', items: ['2027-01-01'] },
    ]);
  });
});
