import type { DiscordDmKind } from './schema';

type DiscordDmKindView = {
  label: string;
  /** 届く時。Bot が送る時刻（notifications/plan.ts）と合わせる */
  timing: string;
  tone: 'info' | 'success';
};

/** Discord DM通知の種類ごとの見せ方。アイコンの地の色は、通知の一覧にそろえる */
export const DISCORD_DM_KIND_VIEWS = {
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
  DATE_NOT_CONFIRMED: {
    label: '日程の確定待ち',
    timing: '毎日 20:00',
    tone: 'info',
  },
} as const satisfies Record<DiscordDmKind, DiscordDmKindView>;
