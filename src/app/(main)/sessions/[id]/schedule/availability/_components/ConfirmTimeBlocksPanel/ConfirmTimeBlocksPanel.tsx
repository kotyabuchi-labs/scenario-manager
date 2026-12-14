'use client';

import { useId, useLayoutEffect, useRef } from 'react';
import { Trash } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as sharedStyles from '../styles';
import { formatTimeBlockDateTimeRange } from '../timeBlockPresentation';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { IconButton } from '@/components/elements/icon-button/icon-button';

import type { AvailabilityTimeBlockInput } from '../../interface';

type ConfirmTimeBlocksPanelProps = {
  timeBlocks: AvailabilityTimeBlockInput[];
  onRemoveTimeBlock: (index: number) => void;
  isPending?: boolean;
};

export const ConfirmTimeBlocksPanel = ({
  timeBlocks,
  onRemoveTimeBlock,
  isPending = false,
}: ConfirmTimeBlocksPanelProps) => {
  const selectedHeadingId = useId();
  const selectedHeadingRef = useRef<HTMLHeadingElement>(null);
  const removeButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef<{
    removedStartAt: string;
    nextStartAt: string | undefined;
  }>(null);

  useLayoutEffect(() => {
    const request = pendingFocus.current;
    if (
      isNil(request) ||
      timeBlocks.some(({ startAt }) => startAt === request.removedStartAt)
    ) {
      return;
    }

    pendingFocus.current = null;
    const nextButton = isNil(request.nextStartAt)
      ? undefined
      : removeButtonRefs.current.get(request.nextStartAt);
    (nextButton ?? selectedHeadingRef.current)?.focus();
  }, [timeBlocks]);

  return (
    <BrowsePanel aria-labelledby={selectedHeadingId} aria-busy={isPending}>
      <div className={sharedStyles.sectionStack}>
        <BrowsePanelHeader
          id={selectedHeadingId}
          headingRef={selectedHeadingRef}
          tabIndex={-1}
          title="選択中の日程"
        />
        {timeBlocks.length === 0 ? (
          <p className={sharedStyles.panelEmptyMessage}>
            日程がまだ選択されていません。
          </p>
        ) : (
          <ul className={sharedStyles.timeBlockList}>
            {timeBlocks.map((block, index) => {
              const label = formatTimeBlockDateTimeRange(block);
              return (
                <li key={block.startAt} className={styles.timeBlockListItem}>
                  <div className={sharedStyles.timeBlockListItemMain}>
                    <p className={sharedStyles.timeBlockDateTime}>
                      {label.primary}
                    </p>
                    <p className={sharedStyles.timeBlockListItemSub}>
                      {label.secondary}
                    </p>
                  </div>
                  <IconButton
                    type="button"
                    size="xs"
                    variant="ghost"
                    status="secondary"
                    aria-label={`${label.dateLabel} ${label.timeLabel.replace('〜', 'から')}を削除`}
                    disabled={isPending}
                    ref={(button) => {
                      if (isNil(button)) {
                        removeButtonRefs.current.delete(block.startAt);
                      } else {
                        removeButtonRefs.current.set(block.startAt, button);
                      }
                    }}
                    onClick={() => {
                      pendingFocus.current = {
                        removedStartAt: block.startAt,
                        nextStartAt: timeBlocks[index + 1]?.startAt,
                      };
                      onRemoveTimeBlock(index);
                    }}
                  >
                    <Trash aria-hidden="true" size={16} />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </BrowsePanel>
  );
};
