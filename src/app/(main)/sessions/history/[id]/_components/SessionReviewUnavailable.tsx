import { useId } from 'react';
import { Warning } from '@phosphor-icons/react/ssr';

import { ENDED_SESSION_SECTION_IDS } from '../sections';
import * as styles from './styles';

/** 自分のレビューを読み込めなかったことを、まだ書いていない表示と区別して示す。 */
export const SessionReviewUnavailable = () => {
  const titleId = useId();

  return (
    <section
      id={ENDED_SESSION_SECTION_IDS.review}
      className={styles.section_root}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <h2 id={titleId} className={styles.section_title}>
        シナリオのレビュー
      </h2>
      <p className={styles.review_unavailable}>
        <Warning size={14} aria-hidden="true" />
        レビューを読み込めませんでした
      </p>
    </section>
  );
};
