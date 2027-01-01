import type { Enums } from './types';

export function extractValues<T extends Record<string, { value: string }>>(
  enumObj: T,
): [T[keyof T]['value']] {
  const values = Object.values(enumObj).map((item) => item.value);
  return values as [T[keyof T]['value']];
}

export const Roles = {
  MODERATOR: {
    value: 'MODERATOR',
    label: 'モデレーター',
  },
  MEMBER: {
    value: 'MEMBER',
    label: 'メンバー',
  },
} as const;

export const SessionPhases = {
  RECRUITING: {
    value: 'RECRUITING',
    label: '募集中',
  },
  PREPARATION: {
    value: 'PREPARATION',
    label: '準備中',
  },
  IN_PROGRESS: {
    value: 'IN_PROGRESS',
    label: '進行中',
  },
  COMPLETED: {
    value: 'COMPLETED',
    label: '完了',
  },
  CANCELLED: {
    value: 'CANCELLED',
    label: '中止',
  },
} as const;

export const HandoutTypes = {
  NONE: {
    value: 'NONE',
    label: 'なし',
  },
  PUBLIC: {
    value: 'PUBLIC',
    label: '公開',
  },
  SECRET: {
    value: 'SECRET',
    label: '秘匿',
  },
} as const;

export const SchedulePhases = {
  ADJUSTING: {
    value: 'ADJUSTING',
    label: '調整中',
  },
  CONFIRMED: {
    value: 'CONFIRMED',
    label: '確定',
  },
} as const;

export const ParticipantTypes = {
  KEEPER: {
    value: 'KEEPER',
    label: 'キーパー',
    shortLabel: 'GM',
  },
  PLAYER: {
    value: 'PLAYER',
    label: 'プレイヤー',
    shortLabel: 'PL',
  },
  SPECTATOR: {
    value: 'SPECTATOR',
    label: '観戦者',
    shortLabel: '観戦',
  },
} as const;

export const ParticipantStatuses = {
  PENDING: {
    value: 'PENDING',
    label: '未確定',
  },
  CONFIRMED: {
    value: 'CONFIRMED',
    label: '確定',
  },
  WITHDRAWN: {
    value: 'WITHDRAWN',
    label: '辞退',
  },
} as const;

export const FeedbackCategories = {
  BUG: {
    value: 'BUG',
    label: '不具合',
  },
  FEATURE: {
    value: 'FEATURE',
    label: '機能要望',
  },
  UI_UX: {
    value: 'UI_UX',
    label: '画面・操作性',
  },
  OTHER: {
    value: 'OTHER',
    label: 'その他',
  },
} as const;

export const FeedbackStatuses = {
  NEW: {
    value: 'NEW',
    label: '新規',
  },
  TRIAGED: {
    value: 'TRIAGED',
    label: '検討中',
  },
  PLANNED: {
    value: 'PLANNED',
    label: '対応予定',
  },
  IN_PROGRESS: {
    value: 'IN_PROGRESS',
    label: '対応中',
  },
  DONE: {
    value: 'DONE',
    label: '完了',
  },
  WONT_FIX: {
    value: 'WONT_FIX',
    label: '対応しない',
  },
  DUPLICATE: {
    value: 'DUPLICATE',
    label: '重複',
  },
} as const;

export const FeedbackPriorities = {
  LOW: {
    value: 'LOW',
    label: '低',
  },
  MEDIUM: {
    value: 'MEDIUM',
    label: '中',
  },
  HIGH: {
    value: 'HIGH',
    label: '高',
  },
  CRITICAL: {
    value: 'CRITICAL',
    label: '緊急',
  },
} as const;

/** 通知の種類。label は行に出す種類の言葉、category は通知の画面の絞り込みの区分（requirements-notifications.md §5.3） */
export const NotificationTypes = {
  SESSION_INVITED: {
    value: 'SESSION_INVITED',
    label: '招待',
    category: 'session',
  },
  APPLICATION_RECEIVED: {
    value: 'APPLICATION_RECEIVED',
    label: '参加申請',
    category: 'session',
  },
  APPLICATION_APPROVED: {
    value: 'APPLICATION_APPROVED',
    label: '参加申請',
    category: 'session',
  },
  APPLICATION_REJECTED: {
    value: 'APPLICATION_REJECTED',
    label: '参加申請',
    category: 'session',
  },
  PARTICIPANT_ADDED: {
    value: 'PARTICIPANT_ADDED',
    label: '参加者',
    category: 'session',
  },
  PARTICIPANT_WITHDRAWN: {
    value: 'PARTICIPANT_WITHDRAWN',
    label: '辞退',
    category: 'session',
  },
  PARTICIPANT_REMOVED: {
    value: 'PARTICIPANT_REMOVED',
    label: '参加者',
    category: 'session',
  },
  KEEPER_REPLACED: {
    value: 'KEEPER_REPLACED',
    label: '参加者',
    category: 'session',
  },
  SCHEDULE_REQUESTED_ON_APPROVAL: {
    value: 'SCHEDULE_REQUESTED_ON_APPROVAL',
    label: 'スケジュール',
    category: 'session',
  },
  SCHEDULE_REQUESTED_ON_RESCHEDULE: {
    value: 'SCHEDULE_REQUESTED_ON_RESCHEDULE',
    label: 'スケジュール',
    category: 'session',
  },
  DATE_CONFIRMED: {
    value: 'DATE_CONFIRMED',
    label: '日程',
    category: 'session',
  },
  SCENARIO_DECIDED: {
    value: 'SCENARIO_DECIDED',
    label: 'シナリオ',
    category: 'session',
  },
  SESSION_CANCELLED: {
    value: 'SESSION_CANCELLED',
    label: '中止',
    category: 'session',
  },
  CHARACTER_SHEET_REQUESTED: {
    value: 'CHARACTER_SHEET_REQUESTED',
    label: 'キャラシ提出',
    category: 'session',
  },
  VIDEO_REGISTERED: {
    value: 'VIDEO_REGISTERED',
    label: 'プレイ動画',
    category: 'session',
  },
  FEEDBACK_STATUS_CHANGED: {
    value: 'FEEDBACK_STATUS_CHANGED',
    label: 'フィードバック',
    category: 'feedback',
  },
  FEEDBACK_COMMENT: {
    value: 'FEEDBACK_COMMENT',
    label: 'フィードバック',
    category: 'feedback',
  },
} as const satisfies {
  [Type in Enums<'notification_type'>]: {
    value: Type;
    label: string;
    category: 'session' | 'feedback';
  };
};

export const SessionVisibilities = {
  PUBLIC: {
    value: 'PUBLIC',
    label: '全体公開',
  },
  FOLLOWERS_ONLY: {
    value: 'FOLLOWERS_ONLY',
    label: 'フォロワーのみ',
  },
  LINK_ONLY: {
    value: 'LINK_ONLY',
    label: 'URLを知っている人だけ',
  },
} as const satisfies {
  [Visibility in Enums<'session_visibility'>]: {
    value: Visibility;
    label: string;
  };
};

export const ScheduleAvailabilities = {
  OK: {
    value: 'OK',
    label: '○',
  },
  MAYBE: {
    value: 'MAYBE',
    label: '△',
  },
  NG: {
    value: 'NG',
    label: '×',
  },
} as const;

export const SessionLinkTypes = {
  DISCORD: {
    value: 'DISCORD',
    label: 'Discord',
  },
  CCFOLIA: {
    value: 'CCFOLIA',
    label: 'ココフォリア',
  },
  OTHER: {
    value: 'OTHER',
    label: 'その他',
  },
} as const;

export const ScheduleCandidateStatuses = {
  PENDING: {
    value: 'PENDING',
    label: '未確定',
  },
  CONFIRMED: {
    value: 'CONFIRMED',
    label: '確定',
  },
  CANCELLED: {
    value: 'CANCELLED',
    label: 'キャンセル',
  },
} as const;
