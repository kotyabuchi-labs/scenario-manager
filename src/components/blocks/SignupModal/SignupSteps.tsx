import { Check } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

const STEP_LABELS = ['基本情報', '追加情報', '通知'] as const;
/** Discord を連携していない人には DM を送れないので、受け取るかは尋ねない */
const STEP_LABELS_WITHOUT_DM = STEP_LABELS.slice(0, 2);

type SignupStepsProps = {
  step: 1 | 2 | 3;
  hasDmStep: boolean;
};

export const SignupSteps = ({ step, hasDmStep }: SignupStepsProps) => (
  <ol aria-label="手順" className={styles.steps}>
    {(hasDmStep ? STEP_LABELS : STEP_LABELS_WITHOUT_DM).map((label, index) => {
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
