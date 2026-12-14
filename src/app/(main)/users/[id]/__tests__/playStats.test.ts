import { describe, expect, it } from 'vitest';

import { getPlayStats, groupPlayRecordsByMonth } from '../playStats';

import type { PlayRecord } from '../interface';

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

const system = (systemName: string): PlayRecord['scenario'] => ({
  scenarioId: 'scenario-1',
  name: 'テストシナリオ',
  systemName,
});

describe('getPlayStats', () => {
  it('記録がないときは回数とシステムを空の状態で返す', () => {
    expect(getPlayStats([])).toEqual({
      gmCount: 0,
      plCount: 0,
      frequentSystems: [],
    });
  });

  it('中止と観戦をGM・PL回数から除き、完了した記録のシステムを数える', () => {
    const result = getPlayStats([
      makeRecord({ role: 'GM', scenario: system('アリアンロッド') }),
      makeRecord(),
      makeRecord({ role: '観戦', scenario: system('アリアンロッド') }),
      makeRecord({
        sessionPhase: 'CANCELLED',
        role: 'GM',
        scenario: system('ソード・ワールド'),
      }),
      makeRecord({ sessionPhase: 'CANCELLED', role: 'PL' }),
    ]);

    expect(result).toEqual({
      gmCount: 1,
      plCount: 1,
      frequentSystems: [{ name: 'アリアンロッド', count: 2 }],
    });
  });

  it('回数順、同数ならシステム名順で先頭3つを返す', () => {
    const result = getPlayStats(
      ['エ', 'ウ', 'イ', 'ア', 'エ'].map((name) =>
        makeRecord({ scenario: system(name) }),
      ),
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
