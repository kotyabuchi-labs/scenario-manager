import { describe, expect, it } from 'vitest';

import { buildPushReminder } from '../reminderMessage';

import type { SessionRow } from '../../notifications/types';

const session: SessionRow = {
  game_session_id: 'gs1',
  session_name: '深海卓',
  session_phase: 'PREPARATION',
  schedule_phase: 'CONFIRMED',
  manager_ids: ['u-gm'],
  rescheduled_at: null,
  scenario: null,
  keeper: null,
};
const block = {
  game_schedule_time_block_id: 'b1',
  session_id: 'gs1',
  start_at: '2026-12-05T04:00:00Z',
  end_at: '2026-12-05T09:00:00Z',
};
const base = { key: 'key', userId: 'u1', session };
/** 20:05 JST */
const now = new Date('2026-12-04T11:05:00Z');

describe('リマインダーを OS の通知にする', () => {
  it(
    '種類ごとに決めた題と本文になり、セッションの開始には日程の日時も入る',
    { meta: { criteria: ['settings.push.reminder-content'] } },
    () => {
      const contentOf = (reminder: Parameters<typeof buildPushReminder>[0]) => {
        const { title, body } = buildPushReminder(reminder, now).payload;
        return { title, body };
      };
      expect(contentOf({ ...base, kind: 'SESSION_DAY_BEFORE', block })).toEqual(
        {
          title: 'セッションの開始',
          body: '「深海卓」の開始が近づいています\n12月5日（土） 13:00〜18:00',
        },
      );
      expect(
        contentOf({ ...base, kind: 'SESSION_HOUR_BEFORE', block }),
      ).toEqual({
        title: 'セッションの開始',
        body: 'まもなく「深海卓」が始まります\n12月5日（土） 13:00〜18:00',
      });
      expect(
        contentOf({
          ...base,
          kind: 'SCHEDULE_NOT_SUBMITTED',
          submittedCount: 1,
          totalCount: 3,
        }),
      ).toEqual({
        title: 'スケジュール',
        body: '「深海卓」のスケジュールがまだ提出されていません',
      });
      expect(
        contentOf({ ...base, kind: 'DATE_NOT_CONFIRMED', memberCount: 3 }),
      ).toEqual({
        title: '日程',
        body: '「深海卓」の全員のスケジュールが揃いました',
      });
    },
  );

  it('開始の知らせは開始時刻まで、毎日の知らせは日本時間のその日の終わりまでに送る', () => {
    expect(
      buildPushReminder({ ...base, kind: 'SESSION_HOUR_BEFORE', block }, now)
        .expires_at,
    ).toBe('2026-12-05T04:00:00.000Z');
    expect(
      buildPushReminder(
        { ...base, kind: 'DATE_NOT_CONFIRMED', memberCount: 3 },
        now,
      ).expires_at,
    ).toBe('2026-12-04T15:00:00.000Z');
  });
});
