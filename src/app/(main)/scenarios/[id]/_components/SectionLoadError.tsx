import { Warning } from '@phosphor-icons/react/ssr';

import * as styles from './styles';

type SectionLoadErrorProps = {
  headingId: string;
  title: string;
};

/** 読み込めなかった節を、0件の表示と区別して示す。 */
export const SectionLoadError = ({
  headingId,
  title,
}: SectionLoadErrorProps) => (
  <div className={styles.section}>
    <h2 id={headingId} className={styles.section_title}>
      {title}
    </h2>
    <div className={styles.section_empty}>
      <p className={styles.section_emptyText}>
        <Warning size={14} aria-hidden="true" />
        {title}を読み込めませんでした
      </p>
    </div>
  </div>
);
