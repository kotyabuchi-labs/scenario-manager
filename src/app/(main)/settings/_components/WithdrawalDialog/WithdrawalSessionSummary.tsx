import * as styles from './styles';

import { ParticipantRoleBadge } from '@/components/blocks/ParticipantRoleBadge';
import { Badge } from '@/components/elements/badge';
import { DateBlock } from '@/components/elements/DateBlock';
import { underlineLabel } from '@/styles/interaction';

import type { WithdrawalSession } from '../../interface';

type WithdrawalSessionSummaryProps = {
  session: WithdrawalSession;
  /** 本人のほかの参加者と申請中の人数を添える */
  withCounts?: boolean;
};

/** セッションの開催日・名前・本人の役割。 */
export const WithdrawalSessionSummary = ({
  session: {
    sessionName,
    date,
    roles,
    isPending,
    confirmedCount,
    pendingCount,
  },
  withCounts = false,
}: WithdrawalSessionSummaryProps) => {
  const counts = [
    confirmedCount > 0 ? `参加者 ${confirmedCount}人` : null,
    pendingCount > 0 ? `申請中 ${pendingCount}人` : null,
  ].filter(Boolean);

  return (
    <>
      <DateBlock date={date} size="small" />
      <span className={styles.session_info}>
        <span className={`${styles.session_name} ${underlineLabel}`}>
          {sessionName}
        </span>
        <span className={styles.session_meta}>
          {roles.map((role) => (
            <ParticipantRoleBadge key={role} participant={role} />
          ))}
          {isPending ? (
            <Badge size="xs" variant="subtle">
              申請中
            </Badge>
          ) : null}
          {withCounts && counts.length > 0 ? (
            <span>{counts.join(' ・ ')}</span>
          ) : null}
        </span>
      </span>
    </>
  );
};
