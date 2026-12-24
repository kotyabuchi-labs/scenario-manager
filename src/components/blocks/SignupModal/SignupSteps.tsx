import { Check } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

const STEP_LABELS = ['基本情報', '追加情報', '通知'] as const;

type SignupStepsProps = {
  step: 1 | 2 | 3;
};

export const SignupSteps = ({ step }: SignupStepsProps) => (
  <ol aria-label="手順" className={styles.steps}>
    {STEP_LABELS.map((label, index) => {
      const number = index + 1;
      const isDone = number < step;

      return (
        <li
          key={label}
          aria-current={number === step ? 'step' : undefined}
          className={styles.step}
        >
          <span
            className={styles.stepCircle({ filled: number <= step })}
            aria-hidden
          >
            {isDone ? <Check size={14} weight="bold" /> : number}
          </span>
          {label}
          {isDone && <span className={styles.visuallyHidden}>（済み）</span>}
        </li>
      );
    })}
  </ol>
);
