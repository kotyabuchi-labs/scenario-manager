import * as styles from './styles';

import type { ReactNode } from 'react';

type PlayHistoryListProps = {
  children: ReactNode;
};

/** 履歴の行（本物とスケルトン）を、同じ面の中に並べる。 */
export const PlayHistoryList = ({ children }: PlayHistoryListProps) => (
  <ul className={styles.history_list}>{children}</ul>
);

export type { PlayHistoryListProps };
