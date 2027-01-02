import { Bell, CaretRight, Warning } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import * as styles from './styles';
import { WithdrawalSessionSummary } from './WithdrawalSessionSummary';

import { Pill } from '@/components/elements/Pill';

import type { WithdrawalSession } from '../../interface';

type WithdrawalCancelledProps = {
  sessions: WithdrawalSession[];
  /** 見出しの ID。入力欄の説明として読み上げる */
  headingId: string;
  /** 送っている間に移ると、退会の結果を受け取れない */
  isPending: boolean;
};

/** 退会すると主催者がいなくなり、中止になるセッション。 */
export const WithdrawalCancelled = ({
  sessions,
  headingId,
  isPending,
}: WithdrawalCancelledProps) => {
  const hasOthers = sessions.some(
    ({ confirmedCount, pendingCount }) => confirmedCount + pendingCount > 0,
  );

  return (
    <section aria-labelledby={headingId} className={styles.warning}>
      <Warning size={16} aria-hidden="true" className={styles.warning_icon} />
      <div className={styles.cancelled}>
        <h3 id={headingId} className={styles.warning_title}>
          {sessions.length}件のセッションが中止になります
        </h3>
        {hasOthers ? (
          <>
            <Pill
              tone="card"
              size="xs"
              icon={<Bell size={12} aria-hidden="true" />}
            >
              参加者と申請中の人に通知
            </Pill>
            <p className={styles.cancelled_hint}>
              ほかの人をGMにすると続けられます。
            </p>
          </>
        ) : null}
        <ul className={styles.cancelled_list} inert={isPending}>
          {sessions.map((session) => (
            <li key={session.sessionId}>
              <Link
                href={`/sessions/${session.sessionId}`}
                className={`group ${styles.cancelled_link}`}
              >
                <WithdrawalSessionSummary session={session} withCounts />
                <CaretRight
                  size={16}
                  aria-hidden="true"
                  className={styles.cancelled_caret}
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
