import { describe, expect, it } from 'vitest';

import {
  isUpcomingSession,
  pickNextSession,
  sortRelatedSessions,
} from '../relatedSessions';

import type { SessionWithKeeper } from '../interface';

const now = new Date('2026-12-07T12:00:00+09:00');

const createSession = (
  gameSessionId: string,
  sessionPhase: SessionWithKeeper['sessionPhase'],
  date?: string,
  startTime: string | null = null,
): SessionWithKeeper => ({
  gameSessionId,
  sessionName: gameSessionId,
  sessionPhase,
  keeper: null,
  participantCount: 0,
  maxParticipantCount: null,
  schedule: date ? { date, startTime, endTime: null, endDate: null } : null,
});

describe('isUpcomingSession', () => {
  it('開始時刻ちょうどは今後に含め、過ぎたら含めない', () => {
    const session = createSession(
      '開始時刻ちょうど',
      'RECRUITING',
      '2026-12-07',
      '12:00',
    );

    expect(isUpcomingSession(session, now)).toBe(true);
    expect(isUpcomingSession(session, new Date(now.getTime() + 1))).toBe(false);
  });

  it('時刻未定はJSTの日付が変わるまで今後に含める', () => {
    const session = createSession('時刻未定', 'PREPARATION', '2026-12-07');

    expect(isUpcomingSession(session, now)).toBe(true);
    expect(
      isUpcomingSession(session, new Date('2026-12-07T14:59:59.999Z')),
    ).toBe(true);
    expect(isUpcomingSession(session, new Date('2026-12-07T15:00:00Z'))).toBe(
      false,
    );
  });
});

describe('pickNextSession', () => {
  it('対象フェーズの中から最も近い今後の日程を選ぶ', () => {
    const next = createSession('次回', 'IN_PROGRESS', '2026-12-07', '12:30');

    expect(
      pickNextSession(
        [
          createSession('募集', 'RECRUITING', '2026-12-09', '10:00'),
          createSession('過去', 'IN_PROGRESS', '2026-12-07', '11:30'),
          createSession('完了', 'COMPLETED', '2026-12-07', '12:00'),
          createSession('中止', 'CANCELLED', '2026-12-07', '12:00'),
          createSession('未定', 'RECRUITING'),
          next,
          createSession('準備中', 'PREPARATION', '2026-12-07', '15:00'),
        ],
        now,
      ),
    ).toBe(next);
  });

  it('日付だけ決まった当日のセッションを翌日より先に選ぶ', () => {
    const today = createSession('当日', 'PREPARATION', '2026-12-07');
    const tomorrow = createSession('翌日', 'RECRUITING', '2026-12-08', '09:00');

    expect(pickNextSession([tomorrow, today], now)).toBe(today);
  });

  it('候補がなければnullを返す', () => {
    expect(
      pickNextSession(
        [
          createSession('未定', 'PREPARATION'),
          createSession('過去', 'IN_PROGRESS', '2026-12-06'),
          createSession('完了', 'COMPLETED', '2026-12-08'),
          createSession('中止', 'CANCELLED', '2026-12-08'),
        ],
        now,
      ),
    ).toBeNull();
  });
});

describe('sortRelatedSessions', () => {
  it('今後は昇順、日程未定の未完了、過去は降順に並べる', () => {
    const soon = createSession(
      '今後・直近',
      'RECRUITING',
      '2026-12-07',
      '12:00',
    );
    const later = createSession('今後・後日', 'IN_PROGRESS', '2026-12-08');
    const unscheduled = createSession('日程未定', 'PREPARATION');
    const completed = createSession(
      '未来の日付で完了',
      'COMPLETED',
      '2026-12-09',
    );
    const recent = createSession(
      '過去・直近',
      'IN_PROGRESS',
      '2026-12-07',
      '11:59',
    );
    const older = createSession('過去・前日', 'RECRUITING', '2026-12-06');
    const completedWithoutDate = createSession('日程未定で完了', 'COMPLETED');
    const cancelled = createSession('中止', 'CANCELLED', '2026-12-07', '12:00');
    const sessions = Object.freeze([
      older,
      completedWithoutDate,
      later,
      unscheduled,
      cancelled,
      recent,
      completed,
      soon,
    ]);

    expect(sortRelatedSessions(sessions, now)).toEqual([
      soon,
      later,
      unscheduled,
      completed,
      recent,
      older,
      completedWithoutDate,
    ]);
  });

  it('並べ替えた後に上位10件を返す', () => {
    const sessions = Array.from({ length: 12 }, (_, index) => {
      const date = `2026-12-${String(19 - index).padStart(2, '0')}`;
      return createSession(date, 'RECRUITING', date);
    });

    expect(sortRelatedSessions(sessions, now)).toEqual(
      sessions.slice(2).reverse(),
    );
  });
});
