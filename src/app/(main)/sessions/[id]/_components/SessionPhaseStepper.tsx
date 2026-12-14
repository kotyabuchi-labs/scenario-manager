import { useId } from 'react';
import { Check } from '@phosphor-icons/react/ssr';

import * as styles from '../styles';

import { SessionPhases } from '@/db/enum';

import type { ReactNode } from 'react';
import type { SessionDetailView } from '../../interface';

type SessionPhaseStepperProps = {
  phase: SessionDetailView['sessionPhase'];
  actions?: ReactNode;
};

const FLOW_STEPS = [
  SessionPhases.RECRUITING,
  SessionPhases.PREPARATION,
  SessionPhases.IN_PROGRESS,
  SessionPhases.COMPLETED,
];

/** セッションの現在の段階と主催者の操作を表示する。 */
export const SessionPhaseStepper = ({
  phase,
  actions,
}: SessionPhaseStepperProps) => {
  const titleId = useId();
  const currentIndex = FLOW_STEPS.findIndex((step) => step.value === phase);

  return (
    <section className={styles.phaseOverview} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.visuallyHidden}>
        進行状況
      </h2>
      <div className={styles.phaseOverview_row}>
        <ol className={styles.phaseOverview_track}>
          {FLOW_STEPS.map((step, index) => {
            const isCompleted = index < currentIndex;
            const isCurrent = index === currentIndex;
            return (
              <li
                key={step.value}
                data-completed={isCompleted || undefined}
                aria-current={isCurrent ? 'step' : undefined}
                className={styles.phaseOverview_trackItem({
                  done: isCompleted,
                })}
              >
                <span
                  className={styles.phaseOverview_marker({
                    state: isCompleted
                      ? 'done'
                      : isCurrent
                        ? 'current'
                        : 'pending',
                  })}
                  aria-hidden="true"
                >
                  {isCompleted ? <Check size={16} weight="bold" /> : index + 1}
                </span>
                <span className={styles.phaseOverview_stepLabel}>
                  {step.label}
                </span>
                {isCompleted ? (
                  <span className={styles.visuallyHidden}>（済み）</span>
                ) : null}
              </li>
            );
          })}
        </ol>
        {actions}
      </div>
      {phase === SessionPhases.CANCELLED.value ? (
        <p className={styles.phaseOverview_cancelNote}>
          このセッションはキャンセルされました。必要に応じて参加者への連絡と関連リンクの整理を行ってください。
        </p>
      ) : null}
    </section>
  );
};
