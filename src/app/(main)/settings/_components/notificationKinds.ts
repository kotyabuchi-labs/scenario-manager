import type { Enums } from '@/db/types';

/** アプリの外へ届く通知の種類。本人が種類ごとに受け取るかを選ぶ */
type NotificationKind = Enums<'notification_opt_out_kind'>;

type NotificationKindView = {
  label: string;
  /** 決まった時に届く種類の、届く時。Bot が送る時刻（notifications/plan.ts）と合わせる */
  timing: string | null;
  tone: 'info' | 'success' | 'neutral';
};

/** 通知の種類ごとの見せ方。アイコンの地の色は、通知の一覧にそろえる */
export const NOTIFICATION_KIND_VIEWS = {
  PARTICIPATION: { label: '参加・招待', timing: null, tone: 'info' },
  SESSION_REQUEST: {
    label: 'スケジュール・キャラシの依頼',
    timing: null,
    tone: 'info',
  },
  DATE_DECISION: { label: '日程の確定・中止', timing: null, tone: 'success' },
  SESSION_CHANGE: {
    label: 'シナリオ・GMの変更',
    timing: null,
    tone: 'success',
  },
  VIDEO: { label: 'プレイ動画の登録', timing: null, tone: 'success' },
  SESSION_DAY_BEFORE: {
    label: 'セッションの開始',
    timing: '前日',
    tone: 'success',
  },
  SESSION_HOUR_BEFORE: {
    label: 'セッションの開始',
    timing: '1時間前',
    tone: 'success',
  },
  SCHEDULE_NOT_SUBMITTED: {
    label: 'スケジュールの未提出',
    timing: '毎日 20:00',
    tone: 'info',
  },
  APPLICATION: { label: '参加申請・辞退', timing: null, tone: 'info' },
  DATE_NOT_CONFIRMED: {
    label: '日程の確定待ち',
    timing: '毎日 20:00',
    tone: 'info',
  },
  FEEDBACK: { label: '運営の対応・コメント', timing: null, tone: 'neutral' },
} as const satisfies Record<NotificationKind, NotificationKindView>;

export type { NotificationKind };
