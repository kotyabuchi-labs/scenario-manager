import * as styles from './styles';

import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';

const steps = ['参加を申請', 'GMが承認', 'セッションの準備'];

type RecruitmentJoinStepsProps = {
  id: string;
  label: string;
  isPending: boolean;
};

/** 申請前と承認待ちで、参加までの流れの現在地を切り替える。 */
export const RecruitmentJoinSteps = ({
  id,
  label,
  isPending,
}: RecruitmentJoinStepsProps) => {
  const current = isPending ? 1 : 0;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className={styles.section}>
      <BrowsePanelHeader id={`${id}-title`} layout="detail" title={label} />
      <ol className={styles.steps_list}>
        {steps.map((title, index) => (
          <li
            key={title}
            aria-current={index === current ? 'step' : undefined}
            className={styles.steps_item}
          >
            <span
              aria-hidden={index < current ? undefined : true}
              className={styles.steps_number({ current: index === current })}
            >
              {index < current ? '済' : index + 1}
            </span>
            <span
              className={styles.steps_title({ current: index === current })}
            >
              {title}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
};
