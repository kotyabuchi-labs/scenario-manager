import { DAY_MS } from '../notifications/constants';
import { toJstDateKey } from '../notifications/format';
import { reminderPathOf } from '../notifications/reminderPath';
import { toPushBody } from './message';

import { fromEpochMs, getTokyoDayStart, parseTimestamp } from '@/lib/dateTime';
import { formatFirstSchedule } from '@/lib/notificationText';

import type { DmKind, Reminder } from '../notifications/types';
import type { PushMessage } from './message';

/** 送る予定に足すリマインダー1件（enqueue_push_reminders の引数の1要素） */
type PushReminder = {
  user_id: string;
  event_key: string;
  kind: DmKind;
  payload: PushMessage;
  expires_at: string;
};

/** リマインダーの OS の通知。題・本文・先は、要件（requirements-settings-push.md の 5.2）の表のとおり */
const buildMessage = (reminder: Reminder): PushMessage => {
  const name = `「${reminder.session.session_name}」`;
  const path = reminderPathOf(reminder);
  switch (reminder.kind) {
    case 'SESSION_DAY_BEFORE':
    case 'SESSION_HOUR_BEFORE': {
      const { start_at, end_at } = reminder.block;
      const line =
        reminder.kind === 'SESSION_HOUR_BEFORE'
          ? `まもなく${name}が始まります`
          : `${name}の開始が近づいています`;
      return {
        title: 'セッションの開始',
        body: toPushBody(
          line,
          formatFirstSchedule([{ startAt: start_at, endAt: end_at }]),
        ),
        path,
      };
    }
    case 'SCHEDULE_NOT_SUBMITTED':
      return {
        title: 'スケジュール',
        body: toPushBody(`${name}のスケジュールがまだ提出されていません`),
        path,
      };
    case 'DATE_NOT_CONFIRMED':
      return {
        title: '日程',
        body: toPushBody(`${name}の全員のスケジュールが揃いました`),
        path,
      };
    default: {
      const unhandled: never = reminder;
      return unhandled;
    }
  }
};

/** 過ぎたら知らせる意味が無くなる時刻。開始の知らせは開始まで、毎日の2種類はその日の終わりまで */
const expiryOf = (reminder: Reminder, now: Date): Date =>
  'block' in reminder
    ? parseTimestamp(reminder.block.start_at)
    : fromEpochMs(
        parseTimestamp(getTokyoDayStart(toJstDateKey(now))).getTime() + DAY_MS,
      );

/** リマインダーを、プッシュ通知で送る予定にする */
export const buildPushReminder = (
  reminder: Reminder,
  now: Date,
): PushReminder => ({
  user_id: reminder.userId,
  event_key: reminder.key,
  kind: reminder.kind,
  payload: buildMessage(reminder),
  expires_at: expiryOf(reminder, now).toISOString(),
});

export type { PushReminder };
