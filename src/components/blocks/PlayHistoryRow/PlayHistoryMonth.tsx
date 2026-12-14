import { useId } from 'react';

import { PlayHistoryList } from './PlayHistoryList';
import * as styles from './styles';

import type { ReactNode } from 'react';

type PlayHistoryMonthProps = {
  heading: string;
  headingLevel: 'h2' | 'h3';
  children: ReactNode;
};

/** 年月の見出しと、その月のセッションの行を表示する。 */
export const PlayHistoryMonth = ({
  heading,
  headingLevel: Heading,
  children,
}: PlayHistoryMonthProps) => {
  // 同期の Server Component でも使える useId で、同じ見出しが複数あっても関連付けを保つ。
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.history_month}>
      <Heading id={headingId} className={styles.history_monthHeading}>
        {heading}
      </Heading>
      <PlayHistoryList>{children}</PlayHistoryList>
    </section>
  );
};

export type { PlayHistoryMonthProps };
