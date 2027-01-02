import { useId } from 'react';

import * as styles from './styles';
import { WithdrawalSessionSummary } from './WithdrawalSessionSummary';

import type { WithdrawalSession } from '../../interface';

type WithdrawalLeavingProps = {
  sessions: WithdrawalSession[];
};

/** 退会すると本人だけが外れ、そのまま続くセッション。 */
export const WithdrawalLeaving = ({ sessions }: WithdrawalLeavingProps) => {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={styles.leaving}>
      <h3 id={headingId} className={styles.leaving_title}>
        外れるセッション
      </h3>
      <ul>
        {sessions.map((session) => (
          <li key={session.sessionId} className={styles.leaving_row}>
            <WithdrawalSessionSummary session={session} />
          </li>
        ))}
      </ul>
    </section>
  );
};
