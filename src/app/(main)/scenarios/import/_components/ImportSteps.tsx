import { Check } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';

export const steps = [
  { id: 'url', label: 'URL を貼る' },
  { id: 'review', label: '確かめる' },
  { id: 'submitting', label: '登録' },
] as const;

type ImportStepsProps = {
  step: (typeof steps)[number]['id'];
};

export const ImportSteps = ({ step }: ImportStepsProps) => {
  const currentIndex = steps.findIndex(({ id }) => id === step);

  return (
    <div className={creationLayout.creationToc}>
      <ol aria-label="手順" className={styles.importSteps_list}>
        {steps.map(({ id, label }, index) => {
          const isCurrent = id === step;
          const isComplete = index < currentIndex;

          return (
            <li
              key={id}
              aria-current={isCurrent ? 'step' : undefined}
              className={styles.importSteps_item}
            >
              <span
                aria-hidden="true"
                className={styles.importSteps_mark}
                data-filled={isCurrent || isComplete}
              >
                {isComplete ? <Check size={14} weight="bold" /> : index + 1}
              </span>
              {label}
              {isComplete && (
                <span className={styles.importSteps_completedLabel}>
                  （済み）
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export type { ImportStepsProps };
