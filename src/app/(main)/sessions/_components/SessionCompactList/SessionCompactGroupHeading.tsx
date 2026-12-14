import { isNil } from 'ramda';

import * as styles from './styles';

import { Badge } from '@/components/elements/badge';

type SessionCompactGroupHeadingProps = {
  title: string;
  /** 見出しの横に出す件数。読み込み中や取得の失敗では渡さない。 */
  count?: number | undefined;
};

/** 縮めた一覧の組の見出し。件数があれば件数バッジを添える。 */
export const SessionCompactGroupHeading = ({
  title,
  count,
}: SessionCompactGroupHeadingProps) => (
  <h3 className={styles.compactGroup_heading}>
    {title}
    {isNil(count) ? null : (
      <>
        <Badge size="sm" variant="muted" aria-hidden="true">
          {count}
        </Badge>
        <span className={styles.srOnly}>{count}件</span>
      </>
    )}
  </h3>
);
