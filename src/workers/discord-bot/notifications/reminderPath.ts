import type { Reminder } from './types';

/** リマインダーから開く画面（サイトの中のパス）。DM のボタンと、OS の通知を押したときで同じ */
export const reminderPathOf = ({ kind, session }: Reminder): string => {
  const sessionPath = `/sessions/${session.game_session_id}`;
  switch (kind) {
    case 'SCHEDULE_NOT_SUBMITTED':
      return `${sessionPath}/schedule/availability`;
    case 'DATE_NOT_CONFIRMED':
      return `${sessionPath}/schedule/confirm`;
    default:
      return sessionPath;
  }
};
