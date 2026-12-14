import { Check } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

type SignupStepsProps = {
  step: 1 | 2;
};

export const SignupSteps = ({ step }: SignupStepsProps) => (
  <ol aria-label="手順" className={styles.steps}>
    <li aria-current={step === 1 ? 'step' : undefined} className={styles.step}>
      <span className={styles.stepCircle({ filled: true })} aria-hidden>
        {step === 1 ? '1' : <Check size={14} weight="bold" />}
      </span>
      基本情報
      {step === 2 && <span className={styles.visuallyHidden}>（済み）</span>}
    </li>
    <li aria-current={step === 2 ? 'step' : undefined} className={styles.step}>
      <span className={styles.stepCircle({ filled: step === 2 })} aria-hidden>
        2
      </span>
      追加情報
    </li>
  </ol>
);
