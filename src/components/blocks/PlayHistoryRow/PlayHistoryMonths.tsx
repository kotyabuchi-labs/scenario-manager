import * as styles from './styles';

import type { ReactNode } from 'react';

type PlayHistoryMonthsProps = {
  children: ReactNode;
};

/** 年月ごとの一覧を並べ、行のレイアウトを切り替えるための容器を作る。 */
export const PlayHistoryMonths = ({ children }: PlayHistoryMonthsProps) => (
  <div className={styles.history_groups}>{children}</div>
);

export type { PlayHistoryMonthsProps };
