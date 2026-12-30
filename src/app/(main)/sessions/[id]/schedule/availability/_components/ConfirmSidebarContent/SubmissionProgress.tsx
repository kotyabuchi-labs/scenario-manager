import * as styles from './styles';

import { Progress } from '@/components/elements/progress';

type SubmissionProgressProps = {
  submittedCount: number;
  memberCount: number;
};

/** おすすめ候補が無いとき、スケジュールを出した人数を示す。 */
export const SubmissionProgress = ({
  submittedCount,
  memberCount,
}: SubmissionProgressProps) => {
  return (
    <div className={styles.submissionProgress}>
      <p className={styles.submissionProgress_label}>
        提出 {submittedCount} / {memberCount}人
      </p>
      <Progress
        label="スケジュールの提出"
        showValue={false}
        value={submittedCount}
        max={memberCount}
      />
      {submittedCount === memberCount ? (
        <p>参加できる時間がそろう候補はありません</p>
      ) : null}
    </div>
  );
};

export type { SubmissionProgressProps };
