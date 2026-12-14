import * as styles from './styles';

import { Skeleton } from '@/components/elements/skeleton';
import { getSessionDateParts } from '@/lib/sessionSchedule';
import { dateBlock } from '@/styled-system/recipes';

type DateBlockProps = {
  date?: string | null | undefined;
  size?: (typeof dateBlock.variantMap.size)[number];
  isHighlighted?: boolean;
  isLoading?: boolean;
  accessiblePrefix?: string | undefined;
  className?: string;
  id?: string;
};

/** JSTで正規化した開催日（YYYY-MM-DD）を、月・日・曜日の順に表示する。 */
export const DateBlock = ({
  date,
  size = 'large',
  isHighlighted = false,
  isLoading = false,
  accessiblePrefix,
  className,
  id,
}: DateBlockProps) => {
  const parts = date ? getSessionDateParts(date) : null;

  if (isLoading) {
    const { root } = dateBlock({ size, tone: 'loading' });
    return (
      <div className={`${root} ${className ?? ''}`} aria-hidden="true">
        <Skeleton variant="rectangle" height="100%" withA11y={false} />
      </div>
    );
  }

  if (!date || !parts) {
    const { root, pendingLabel, pendingCaption } = dateBlock({
      size,
      tone: isHighlighted ? 'pendingAccent' : 'pending',
    });
    return (
      <span id={id} className={`${root} ${className ?? ''}`}>
        <span className={styles.screenReaderOnly}>日程未定</span>
        <strong className={pendingLabel} aria-hidden="true">
          未定
        </strong>
        {size === 'large' ? (
          <span className={pendingCaption}>日程調整</span>
        ) : null}
      </span>
    );
  }

  const block = dateBlock({
    size,
    tone: isHighlighted ? 'accent' : 'default',
  });

  return (
    <time
      id={id}
      dateTime={date}
      className={`${block.root} ${className ?? ''}`}
    >
      {accessiblePrefix ? (
        <span className={styles.screenReaderOnly}>{accessiblePrefix}</span>
      ) : null}
      <span className={styles.screenReaderOnly}>
        {parts.month}月{parts.day}日（{parts.weekday}）
      </span>
      {size !== 'monthGrouped' ? (
        <span className={block.month} aria-hidden="true">
          {parts.month}月
        </span>
      ) : null}
      <strong className={block.day} aria-hidden="true">
        {parts.day}
      </strong>
      <span className={block.weekday} aria-hidden="true">
        {parts.weekday}
      </span>
    </time>
  );
};

export type { DateBlockProps };
