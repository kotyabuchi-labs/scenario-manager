'use client';

import { useLayoutEffect, useRef } from 'react';
import { Trash } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as sharedStyles from '../styles';
import { formatTimeBlockDateTimeRange } from '../timeBlockPresentation';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { getUpcomingTimeBlocks } from '@/lib/availability/timeBlockUtils';

import type { AvailabilityTimeBlockInput } from '../../interface';

type SubmitTimeBlocksPanelProps = {
  timeBlocks: AvailabilityTimeBlockInput[];
  isPending?: boolean;
  onRemoveTimeBlock: (index: number) => void;
};

export const SubmitTimeBlocksPanel = ({
  timeBlocks,
  isPending = false,
  onRemoveTimeBlock,
}: SubmitTimeBlocksPanelProps) => {
  const upcomingTimeBlocks = getUpcomingTimeBlocks(timeBlocks);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const removedIndex = useRef<number | null>(null);

  useLayoutEffect(() => {
    const index = removedIndex.current;
    if (isNil(index)) return;
    removedIndex.current = null;

    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>(
      '[data-remove-time-block]',
    );
    const target =
      buttons?.[Math.min(index, timeBlocks.length - 1)] ?? headingRef.current;
    target?.focus();
  }, [timeBlocks.length]);

  const handleRemove = (index: number) => {
    removedIndex.current = index;
    onRemoveTimeBlock(index);
  };

  return (
    <BrowsePanel aria-busy={isPending}>
      <div className={styles.selectedTimeBlocksPanel}>
        <BrowsePanelHeader
          headingRef={headingRef}
          title={`あなたのスケジュール ${timeBlocks.length}件`}
        />
        {timeBlocks.length === 0 ? (
          <p className={sharedStyles.helperText}>
            まだスケジュールがありません。
          </p>
        ) : (
          <ul ref={listRef} className={sharedStyles.timeBlockList}>
            {timeBlocks.map((block, index) => {
              const label = formatTimeBlockDateTimeRange(block);
              const isPast = !upcomingTimeBlocks.includes(block);
              return (
                <li
                  key={`${block.startAt}-${block.endAt}`}
                  className={styles.timeBlockListItem}
                >
                  <div className={sharedStyles.timeBlockListItemMain}>
                    <p className={styles.timeBlockListItemLabel({ isPast })}>
                      <span>{label.dateLabel}</span>
                      <span className={styles.timeBlockListItemTimeGroup}>
                        <span>{label.timeLabel}</span>
                        <span className={sharedStyles.timeBlockListItemSub}>
                          （{label.secondary}）
                        </span>
                      </span>
                    </p>
                    {isPast ? (
                      <Badge size="xs" variant="muted">
                        終了
                      </Badge>
                    ) : null}
                  </div>

                  <div className={styles.timeBlockListItemActions}>
                    <IconButton
                      type="button"
                      data-remove-time-block
                      size="xs"
                      variant="ghost"
                      status="secondary"
                      aria-label={`${label.dateLabel} ${label.timeLabel.replace('〜', 'から')}を削除`}
                      disabled={isPending}
                      onClick={() => handleRemove(index)}
                    >
                      <Trash aria-hidden="true" size={14} />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </BrowsePanel>
  );
};
