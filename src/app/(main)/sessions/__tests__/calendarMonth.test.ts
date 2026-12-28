import { describe, expect, it } from 'vitest';

import {
  getCalendarAvailabilityEntries,
  getCalendarMarkedDates,
  getCalendarMonthSessions,
  getCalendarSessionEntries,
  getCalendarWeeks,
} from '../calendarMonth';
import { DAYS_PER_WEEK, getCalendarRange } from '../calendarRange';

import type { CalendarSession } from '../interface';

const createCalendarSession = (
  gameSessionId: string,
  overrides: Partial<CalendarSession> = {},
): CalendarSession => ({
  gameSessionId,
  sessionName: gameSessionId,
  sessionPhase: 'PREPARATION',
  schedulePhase: 'CONFIRMED',
  scheduleDate: null,
  scenario: null,
  scheduleTimeBlocks: [],
  myRole: 'PLAYER',
  isOrganizer: false,
  isHost: false,
  ...overrides,
});

const novemberRange = getCalendarRange(2026, 11);

describe('getCalendarWeeks', () => {
  it.each([
    {
      month: 2,
      weekCount: 4,
      firstDate: '2027-02-01',
      lastDate: '2027-02-28',
    },
    {
      month: 11,
      weekCount: 5,
      firstDate: '2027-11-01',
      lastDate: '2027-12-05',
    },
    {
      month: 8,
      weekCount: 6,
      firstDate: '2027-07-26',
      lastDate: '2027-09-05',
    },
  ])('$month 月は月曜から始まる $weekCount 週を返す', ({
    month,
    weekCount,
    firstDate,
    lastDate,
  }) => {
    const weeks = getCalendarWeeks(2027, month, '2027-02-01');

    expect(weeks).toHaveLength(weekCount);
    expect(weeks.every((week) => week.length === DAYS_PER_WEEK)).toBe(true);
    expect(weeks[0]?.[0]?.dateKey).toBe(firstDate);
    expect(weeks.at(-1)?.at(-1)?.dateKey).toBe(lastDate);
  });

  it('当月の今日と過去の日を区別する', () => {
    const days = getCalendarWeeks(2026, 12, '2026-12-02').flat();

    expect(days.slice(0, 4)).toEqual([
      {
        dateKey: '2026-11-30',
        day: 30,
        isCurrentMonth: false,
        isToday: false,
        isPast: false,
      },
      {
        dateKey: '2026-12-01',
        day: 1,
        isCurrentMonth: true,
        isToday: false,
        isPast: true,
      },
      {
        dateKey: '2026-12-02',
        day: 2,
        isCurrentMonth: true,
        isToday: true,
        isPast: false,
      },
      {
        dateKey: '2026-12-03',
        day: 3,
        isCurrentMonth: true,
        isToday: false,
        isPast: false,
      },
    ]);
  });
});

describe('getCalendarSessionEntries', () => {
  it('日をまたぐブロックをJSTの開始日と翌日に振り分ける', () => {
    const session = createCalendarSession('夜のセッション', {
      scheduleTimeBlocks: [
        {
          startAt: '2026-11-05T13:00:00Z',
          endAt: '2026-11-05T17:00:00Z',
        },
      ],
    });

    const entries = getCalendarSessionEntries([session], novemberRange);

    expect([...entries]).toEqual([
      [
        '2026-11-05',
        [
          {
            gameSessionId: '夜のセッション',
            title: '夜のセッション',
            timeLabel: '22:00',
            startsAt: '2026-11-05T22:00',
          },
        ],
      ],
      [
        '2026-11-06',
        [
          {
            gameSessionId: '夜のセッション',
            title: '夜のセッション',
            timeLabel: '〜02:00',
            startsAt: '2026-11-05T22:00',
          },
        ],
      ],
    ]);
  });

  it('3日以上にまたがるブロックは、間の日の時刻ラベルを空にする', () => {
    const session = createCalendarSession('合宿のセッション', {
      scheduleTimeBlocks: [
        {
          startAt: '2026-11-05T01:00:00Z',
          endAt: '2026-11-07T03:00:00Z',
        },
      ],
    });

    const entries = getCalendarSessionEntries([session], novemberRange);

    expect(
      [...entries].map(([dateKey, [entry]]) => [dateKey, entry?.timeLabel]),
    ).toEqual([
      ['2026-11-05', '10:00'],
      ['2026-11-06', null],
      ['2026-11-07', '〜12:00'],
    ]);
  });

  it('日付だけの日程は時刻ラベルを空にする', () => {
    const session = createCalendarSession('日付だけのセッション', {
      scheduleDate: '2026-11-10',
    });

    const entries = getCalendarSessionEntries([session], novemberRange);

    expect(entries.get('2026-11-10')).toEqual([
      {
        gameSessionId: '日付だけのセッション',
        title: '日付だけのセッション',
        timeLabel: null,
        startsAt: null,
      },
    ]);
  });

  it('範囲の両端に接するだけのブロックを除き、範囲内に続く日を返す', () => {
    const session = createCalendarSession('範囲境界のセッション', {
      scheduleTimeBlocks: [
        {
          startAt: '2026-10-25T14:00:00Z',
          endAt: novemberRange.instantStart,
        },
        {
          startAt: '2026-10-25T14:30:00Z',
          endAt: '2026-10-25T16:00:00Z',
        },
        {
          startAt: novemberRange.instantEnd,
          endAt: '2026-12-06T16:00:00Z',
        },
      ],
    });

    const entries = getCalendarSessionEntries([session], novemberRange);

    expect([...entries.keys()]).toEqual(['2026-10-26']);
    expect(entries.get('2026-10-26')).toMatchObject([
      { gameSessionId: session.gameSessionId, timeLabel: '〜01:00' },
    ]);
  });

  it('同じ日の日程をJSTの開始時刻順に並べる', () => {
    const sessions = [
      createCalendarSession('昼', {
        scheduleTimeBlocks: [
          {
            startAt: '2026-11-10T03:00:00Z',
            endAt: '2026-11-10T06:00:00Z',
          },
        ],
      }),
      createCalendarSession('時刻未定', { scheduleDate: '2026-11-10' }),
      createCalendarSession('午前', {
        scheduleDate: '2026-11-10T01:00:00+00:00',
      }),
      createCalendarSession('朝', {
        scheduleTimeBlocks: [
          {
            startAt: '2026-11-10T09:00:00+09:00',
            endAt: '2026-11-10T10:00:00+09:00',
          },
        ],
      }),
    ];

    const entries = getCalendarSessionEntries(sessions, novemberRange);

    expect(
      entries.get('2026-11-10')?.map(({ timeLabel }) => timeLabel),
    ).toEqual(['09:00', '10:00', '12:00', null]);
  });
});

describe('getCalendarMonthSessions', () => {
  it('前後の月を除いて、各セッションを当月の最初の日付順に並べる', () => {
    const dateOnly = createCalendarSession('日付だけ', {
      scheduleDate: '2026-11-10',
    });
    const multipleDates = createCalendarSession('複数の日程', {
      scheduleTimeBlocks: [
        { startAt: '2026-11-12T03:00:00Z', endAt: '2026-11-12T06:00:00Z' },
        { startAt: '2026-11-05T03:00:00Z', endAt: '2026-11-05T06:00:00Z' },
      ],
    });
    const crossesMonth = createCalendarSession('前月から続く日程', {
      scheduleTimeBlocks: [
        { startAt: '2026-10-31T13:00:00Z', endAt: '2026-10-31T17:00:00Z' },
      ],
    });
    const sessions = [
      dateOnly,
      multipleDates,
      createCalendarSession('前月のみ', { scheduleDate: '2026-10-31' }),
      crossesMonth,
      createCalendarSession('翌月のみ', { scheduleDate: '2026-12-01' }),
      createCalendarSession('日程未定'),
    ];
    const entries = getCalendarSessionEntries(sessions, novemberRange);

    expect(getCalendarMonthSessions(sessions, entries, '2026-11')).toEqual([
      { session: crossesMonth, date: '2026-11-01' },
      { session: multipleDates, date: '2026-11-05' },
      { session: dateOnly, date: '2026-11-10' },
    ]);
  });
});

describe('getCalendarMarkedDates', () => {
  it('日をまたぐ日程を含め、予定のある日を重複なく日付順に返す', () => {
    const sessions = [
      createCalendarSession('日付だけのセッション', {
        scheduleDate: '2026-11-06',
      }),
      createCalendarSession('夜のセッション', {
        scheduleTimeBlocks: [
          {
            startAt: '2026-11-05T13:00:00Z',
            endAt: '2026-11-05T17:00:00Z',
          },
        ],
      }),
      createCalendarSession('日付が範囲外のセッション', {
        scheduleDate: novemberRange.wallEnd,
      }),
      createCalendarSession('日付未定のセッション'),
    ];

    expect(getCalendarMarkedDates(sessions, novemberRange)).toEqual([
      '2026-11-05',
      '2026-11-06',
    ]);
  });
});

describe('getCalendarAvailabilityEntries', () => {
  it('日をまたぐ枠を、JSTの日ごとの時間帯に分ける', () => {
    const blocks = [
      {
        gameSessionId: 'night',
        sessionName: '夜の卓',
        startAt: '2026-11-05T11:00:00Z',
        endAt: '2026-11-05T17:00:00Z',
      },
      {
        gameSessionId: 'midnight',
        sessionName: '深夜までの卓',
        startAt: '2026-11-07T20:00:00+09:00',
        endAt: '2026-11-08T00:00:00+09:00',
      },
    ];
    const entries = getCalendarAvailabilityEntries(blocks, novemberRange);

    expect([...entries.keys()]).toEqual([
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
    ]);
    expect(entries.get('2026-11-05')).toMatchObject([
      { title: '夜の卓', timeLabel: '20:00〜24:00' },
    ]);
    expect(entries.get('2026-11-06')).toMatchObject([
      { title: '夜の卓', timeLabel: '00:00〜02:00' },
    ]);
    expect(entries.get('2026-11-07')).toMatchObject([
      { title: '深夜までの卓', timeLabel: '20:00〜24:00' },
    ]);
  });

  it('表示範囲に重なる部分だけを振り分ける', () => {
    const block = {
      gameSessionId: 'edge',
      sessionName: '範囲境界の卓',
      startAt: '2026-10-25T11:00:00Z',
      endAt: '2026-10-25T17:00:00Z',
    };
    const entries = getCalendarAvailabilityEntries(
      [block, { ...block, endAt: novemberRange.instantStart }],
      novemberRange,
    );

    expect([...entries.keys()]).toEqual(['2026-10-26']);
    expect(entries.get('2026-10-26')).toMatchObject([
      { gameSessionId: 'edge', timeLabel: '00:00〜02:00' },
    ]);
  });
});
