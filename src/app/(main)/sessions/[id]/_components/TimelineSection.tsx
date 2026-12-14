import { useId } from 'react';

import * as styles from '../styles';

import { formatMonthDayJst } from '@/lib/formatters';

import type { TimelineEvent } from '../../interface';

type TimelineSectionProps = {
  events: TimelineEvent[];
};

export const TimelineSection = ({ events }: TimelineSectionProps) => {
  const titleId = useId();

  return (
    <section className={styles.detailSection} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.sectionTitle}>
        タイムライン
      </h2>
      {events.length > 0 ? (
        <ol className={styles.timeline_list}>
          {events.map((event) => (
            <li
              key={`${event.type}-${event.date}-${event.actor?.userId ?? ''}`}
              className={styles.timeline_item}
            >
              <span className={styles.timeline_marker} aria-hidden="true" />
              <div className={styles.timeline_content}>
                <p className={styles.timeline_description}>
                  {event.description}
                </p>
                <time dateTime={event.date} className={styles.timeline_date}>
                  {formatMonthDayJst(event.date)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.emptyText}>まだイベントはありません</p>
      )}
    </section>
  );
};

export type { TimelineSectionProps };
