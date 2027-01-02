import type { ParticipantRole } from '@/components/blocks/ParticipantRoleBadge/labels';

/** 退会すると中止になるか外れる、終わっていないセッション */
type WithdrawalSession = {
  sessionId: string;
  sessionName: string;
  /** 開催日（日本時間の YYYY-MM-DD）。決まっていなければ null */
  date: string | null;
  /** ほかに主催者がいないので、退会すると中止になる */
  willCancel: boolean;
  /** 本人の役割。申請中なら、参加の役割は含めない */
  roles: ParticipantRole[];
  isPending: boolean;
  /** 本人を除いた人数 */
  confirmedCount: number;
  pendingCount: number;
};

export type { WithdrawalSession };
