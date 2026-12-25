import { useId } from 'react';
import { GitMerge } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { buildFeedbackDetailHref } from '../../feedbackSearchUrl';
import { DetailLoadError } from './DetailLoadError';
import * as styles from './styles';

import type { FeedbackDetail } from '../../interface';

type MergedFeedbacksProps = {
  feedback: Pick<FeedbackDetail, 'mergedFeedbacks'>;
  listQuery: string;
};

/** この投稿に統合された投稿へのリンクを並べる。 */
export const MergedFeedbacks = ({
  feedback,
  listQuery,
}: MergedFeedbacksProps) => {
  const headingId = useId();
  const { mergedFeedbacks } = feedback;

  if (mergedFeedbacks?.length === 0) return null;

  const heading = (
    <h2 id={headingId} className={styles.mergedFeedbacks_heading}>
      <GitMerge size={18} aria-hidden="true" />
      統合された投稿
    </h2>
  );

  if (isNil(mergedFeedbacks)) {
    return (
      <section className={styles.mergedFeedbacks} aria-labelledby={headingId}>
        {heading}
        <DetailLoadError subject="統合された投稿" />
      </section>
    );
  }

  return (
    <section className={styles.mergedFeedbacks} aria-labelledby={headingId}>
      {heading}
      <ul className={styles.mergedFeedbacks_list}>
        {mergedFeedbacks.map(({ feedbackId, title }) => (
          <li key={feedbackId}>
            <Link
              href={buildFeedbackDetailHref(feedbackId, listQuery)}
              className={styles.mergedFeedbacks_link}
            >
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};
