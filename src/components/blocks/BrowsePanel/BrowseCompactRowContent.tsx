import * as styles from './styles';

import type { ReactNode } from 'react';

type BrowseCompactRowContentProps = {
  leading?: ReactNode;
  eyebrow: ReactNode;
  title: ReactNode;
  summary: ReactNode;
};

/** 縮めた一覧の行で、補助ブロックと3段のテキストを並べる。 */
export const BrowseCompactRowContent = ({
  leading,
  eyebrow,
  title,
  summary,
}: BrowseCompactRowContentProps) => (
  <>
    {leading ? (
      <div className={styles.compactRow_leading}>{leading}</div>
    ) : null}
    <div className={styles.compactRow_text}>
      <div className={styles.compactRow_eyebrow}>{eyebrow}</div>
      <div className={styles.compactRow_title}>{title}</div>
      <div className={styles.compactRow_summary}>{summary}</div>
    </div>
  </>
);
