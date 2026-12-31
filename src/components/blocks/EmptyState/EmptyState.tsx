import { isNil } from 'ramda';

import * as styles from './styles';

type EmptyStateProps = {
  /** 見出しの上に出すアイコン。大きさと色はこの部品がそろえる。 */
  icon: React.ReactNode;
  title: string;
  /** 見出しだけでは分からない補足。無ければ書かない */
  description?: string;
} & React.PropsWithChildren;

/** 一覧に出すものが無いときの表示。アイコンと見出し、必要なら説明と、次に取れる操作（children）を中央にそろえて出す。 */
export const EmptyState = ({
  icon,
  title,
  description,
  children,
}: EmptyStateProps) => (
  <div className={styles.emptyState}>
    <span className={styles.emptyState_icon} aria-hidden="true">
      {icon}
    </span>
    <p className={styles.emptyState_title}>{title}</p>
    {isNil(description) ? null : (
      <p className={styles.emptyState_subtitle}>{description}</p>
    )}
    {children}
  </div>
);

export type { EmptyStateProps };
