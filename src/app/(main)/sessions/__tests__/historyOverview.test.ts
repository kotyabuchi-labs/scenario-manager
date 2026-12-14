import { describe, expect, it } from 'vitest';

import { aggregateHistoryOverview } from '../historyOverview';

import type { HistoryEntry } from '../interface';

const viewerId = 'viewer';
const endOf2026 = '2026-12-31';

const entry = (
  id: string,
  overrides: Partial<HistoryEntry> = {},
): HistoryEntry => ({
  id,
  role: 'PLAYER',
  phase: 'COMPLETED',
  systemId: null,
  systemName: null,
  scheduleDate: '2026-06-12',
  keeperId: null,
  isHost: false,
  isOrganizer: false,
  myParticipantStatus: 'CONFIRMED',
  ...overrides,
});

describe('aggregateHistoryOverview', () => {
  it('今年の完了分を観戦も含めて集計し、確定日程の分と同行者の実人数を返す', () => {
    const entries = [
      entry('keeper', { role: 'KEEPER', keeperId: viewerId, isHost: true }),
      entry('spectator', { role: 'SPECTATOR', keeperId: 'other-keeper' }),
      entry('no-blocks', { keeperId: 'other-keeper' }),
      entry('cancelled', { phase: 'CANCELLED', keeperId: 'cancelled-keeper' }),
      entry('host', {
        role: 'host',
        isHost: true,
        isOrganizer: true,
        myParticipantStatus: null,
        keeperId: 'host-session-keeper',
      }),
      entry('no-date', { scheduleDate: null, keeperId: 'undated-keeper' }),
    ];
    const firstBlock = {
      startAt: '2026-06-12T19:00:00+09:00',
      endAt: '2026-06-12T20:15:00+09:00',
    };
    const secondBlock = {
      startAt: '2026-06-13T19:00:00+09:00',
      endAt: '2026-06-13T19:30:00+09:00',
    };
    const details = new Map([
      [
        'keeper',
        {
          blocks: [firstBlock, secondBlock],
          confirmedUserIds: [viewerId, 'shared-player'],
        },
      ],
      [
        'spectator',
        {
          blocks: [secondBlock],
          confirmedUserIds: [viewerId, 'shared-player', 'other-spectator'],
        },
      ],
      ['no-blocks', { blocks: [], confirmedUserIds: ['other-player'] }],
      [
        'cancelled',
        { blocks: [firstBlock], confirmedUserIds: ['cancelled-player'] },
      ],
      ['host', { blocks: [firstBlock], confirmedUserIds: ['host-player'] }],
      ['no-date', { blocks: [], confirmedUserIds: ['undated-player'] }],
    ]);

    const overview = aggregateHistoryOverview(
      entries,
      details,
      viewerId,
      endOf2026,
    );

    expect(overview).toMatchObject({
      year: 2026,
      summary: {
        sessionCount: 3,
        keeperCount: 1,
        playMinutes: 135,
        companionCount: 4,
      },
    });
  });

  it.each([
    { today: '2026-12-31', year: 2026, playMinutes: 60 },
    { today: '2027-01-01', year: 2027, playMinutes: 90 },
  ])('最初の確定日程の日本時間で $year 年の開催を判定する', ({
    today,
    year,
    playMinutes,
  }) => {
    const entries = [
      entry('before-midnight', { scheduleDate: '2027-01-01' }),
      entry('after-midnight', { scheduleDate: '2026-12-31' }),
    ];
    const details = new Map([
      [
        'before-midnight',
        {
          blocks: [
            {
              startAt: '2026-12-31T14:30:00Z',
              endAt: '2026-12-31T15:30:00Z',
            },
          ],
          confirmedUserIds: [],
        },
      ],
      [
        'after-midnight',
        {
          blocks: [
            {
              startAt: '2026-12-31T15:30:00Z',
              endAt: '2026-12-31T17:00:00Z',
            },
          ],
          confirmedUserIds: [],
        },
      ],
    ]);

    const overview = aggregateHistoryOverview(
      entries,
      details,
      viewerId,
      today,
    );

    expect(overview).toMatchObject({
      year,
      summary: {
        sessionCount: 1,
        keeperCount: 0,
        playMinutes,
        companionCount: 0,
      },
    });
  });

  it('履歴全体の件数を集計し、システムを件数順、同数なら名前順に並べる', () => {
    const entries = [
      entry('past', {
        role: 'KEEPER',
        scheduleDate: '2025-06-12',
        systemId: 'gamma',
        systemName: 'Gamma',
      }),
      entry('cancelled-host', {
        role: 'host',
        phase: 'CANCELLED',
        systemId: 'gamma',
        systemName: 'Gamma',
      }),
      entry('spectator', {
        role: 'SPECTATOR',
        systemId: 'beta',
        systemName: 'Beta',
      }),
      entry('cancelled-player', {
        phase: 'CANCELLED',
        systemId: 'alpha',
        systemName: 'Alpha',
      }),
      entry('no-system'),
    ];

    const overview = aggregateHistoryOverview(
      entries,
      new Map(),
      viewerId,
      endOf2026,
    );

    expect(overview.facets).toEqual({
      roles: { keeper: 1, player: 2, spectator: 1 },
      statuses: { completed: 3, cancelled: 2 },
      systems: [
        { systemId: 'gamma', name: 'Gamma', count: 2 },
        { systemId: 'alpha', name: 'Alpha', count: 1 },
        { systemId: 'beta', name: 'Beta', count: 1 },
      ],
    });
  });
});
