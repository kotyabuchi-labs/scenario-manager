import * as styles from './styles';

import { DateBlock } from '@/components/elements/DateBlock';

import type { ReactNode } from 'react';

type PlayHistoryRowContentProps = {
  date?: string | undefined;
  isLoading?: boolean;
  title: ReactNode;
  metadata: ReactNode;
};

/** 履歴の行とスケルトンで日付、タイトル、参加情報の配置をそろえる。 */
export const PlayHistoryRowContent = ({
  date,
  isLoading = false,
  title,
  metadata,
}: PlayHistoryRowContentProps) => (
  <>
    <DateBlock
      date={date}
      isLoading={isLoading}
      size="monthGrouped"
      className={styles.historyRow_date}
    />
    <div className={styles.historyRow_title}>{title}</div>
    <div className={styles.historyRow_metadata}>{metadata}</div>
  </>
);
