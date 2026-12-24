import { describe, expect, it } from 'vitest';

import { getPlayStats, groupPlayRecordsByMonth } from '../playStats';

import type { CompletedPlay, PlayRecord } from '../interface';

const makeRecord = (overrides: Partial<PlayRecord> = {}): PlayRecord => ({
  gameSessionId: 'session-1',
  sessionName: 'テストセッション',
  sessionPhase: 'COMPLETED',
  scenario: null,
  startsAt: null,
  durationMinutes: null,
  role: 'PL',
  participants: [],
  ...overrides,
});

const makePlay = (
  role: CompletedPlay['role'],
  systemName: string | null = null,
): CompletedPlay => ({ role, systemName });

describe('getPlayStats', () => {
  it('記録がないときは回数とシステムを空の状態で返す', () => {
    expect(getPlayStats([])).toEqual({
      gmCount: 0,
      plCount: 0,
      frequentSystems: [],
    });
  });

  it('観戦をGM・PL回数から除き、システムには数える', () => {
    const result = getPlayStats([
      makePlay('GM', 'アリアンロッド'),
      makePlay('PL'),
      makePlay('観戦', 'アリアンロッド'),
    ]);

    expect(result).toEqual({
      gmCount: 1,
      plCount: 1,
      frequentSystems: [{ name: 'アリアンロッド', count: 2 }],
    });
  });

  it('回数順、同数ならシステム名順で先頭3つを返す', () => {
    const result = getPlayStats(
      ['エ', 'ウ', 'イ', 'ア', 'エ'].map((name) => makePlay('PL', name)),
    );

    expect(result.frequentSystems).toEqual([
      { name: 'エ', count: 2 },
      { name: 'ア', count: 1 },
      { name: 'イ', count: 1 },
    ]);
  });
});

describe('groupPlayRecordsByMonth', () => {
  it('記録がないときはグループを返さない', () => {
    expect(groupPlayRecordsByMonth([])).toEqual([]);
  });

  it('JSTの月・年の境界で分け、月と記録を新しい順に並べる', () => {
    const november = makeRecord({
      startsAt: '2026-11-30T14:59:59Z',
    });
    const december = makeRecord({
      startsAt: '2026-11-30T15:00:00Z',
    });
    const lateDecember = makeRecord({
      startsAt: '2026-12-31T14:59:59Z',
    });
    const january = makeRecord({
      startsAt: '2026-12-31T15:00:00Z',
    });
    const undated = makeRecord();

    expect(
      groupPlayRecordsByMonth([
        undated,
        december,
        november,
        january,
        lateDecember,
      ]),
    ).toEqual([
      { heading: '2027年1月', records: [january] },
      { heading: '2026年12月', records: [lateDecember, december] },
      { heading: '2026年11月', records: [november] },
      { heading: '開催日未定', records: [undated] },
    ]);
  });
});
