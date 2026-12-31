import { useId } from 'react';

import { DeletionLogHeader } from './DeletionLogHeader';
import { FeedbackDeletionCard } from './FeedbackDeletionCard';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { FeedbackDeletion } from '../interface';

type FeedbackDeletionsProps = {
  deletions: FeedbackDeletion[];
};

/** 運営が削除した投稿と理由の一覧。 */
export const FeedbackDeletions = ({ deletions }: FeedbackDeletionsProps) => {
  const headingId = useId();

  return (
    <div className={styles.shell}>
      <BrowsePanel layout="list" aria-labelledby={headingId}>
        <div className={styles.content}>
          <DeletionLogHeader headingId={headingId} count={deletions.length} />
          {deletions.length === 0 ? (
            <p className={styles.empty}>削除の記録はありません</p>
          ) : (
            <ul className={styles.list}>
              {deletions.map((deletion) => (
                <li key={deletion.deletionId}>
                  <FeedbackDeletionCard deletion={deletion} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </BrowsePanel>
    </div>
  );
};
