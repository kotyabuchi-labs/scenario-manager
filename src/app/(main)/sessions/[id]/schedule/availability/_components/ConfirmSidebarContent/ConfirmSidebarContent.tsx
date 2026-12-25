'use client';

import { useId } from 'react';
import { Check, Minus } from '@phosphor-icons/react/ssr';

import { ConfirmTimeBlocksPanel } from '../ConfirmTimeBlocksPanel';
import {
  helperText,
  panelEmptyMessage,
  sectionStack,
  timeBlockDateTime,
} from '../styles';
import {
  formatCandidateSum,
  formatCoverageLabel,
  formatTimeBlockDateTimeRange,
} from '../timeBlockPresentation';
import * as styles from './styles';

import {
  BrowsePanel,
  BrowsePanelHeader,
} from '@/components/blocks/BrowsePanel';
import { Badge } from '@/components/elements/badge';
import { isSameTimeBlock } from '@/lib/availability/timeBlockUtils';

import type {
  AvailabilityTimeBlockInput,
  RecommendationGroup,
  RecommendationItem,
} from '../../interface';

/** 押したのに選べなかった候補と、その理由。 */
type RecommendationError = Pick<RecommendationItem, 'recommendationId'> & {
  message: string;
};

type ConfirmSidebarContentProps = {
  groups: RecommendationGroup[];
  selectedTimeBlocks: AvailabilityTimeBlockInput[];
  onClickRecommendation: (item: RecommendationItem) => void;
  onRemoveTimeBlock: (index: number) => void;
  isPending?: boolean;
  emptyMessage?: string;
  error?: RecommendationError | undefined;
};

export const ConfirmSidebarContent = ({
  groups,
  selectedTimeBlocks,
  onClickRecommendation,
  onRemoveTimeBlock,
  isPending = false,
  emptyMessage = 'スケジュールが不足しています。参加者の提出後におすすめ候補を表示します。',
  error,
}: ConfirmSidebarContentProps) => {
  const recommendationHeadingId = useId();

  return (
    <div className={sectionStack}>
      <BrowsePanel aria-labelledby={recommendationHeadingId}>
        <div className={sectionStack}>
          <BrowsePanelHeader
            id={recommendationHeadingId}
            title="おすすめ候補"
            description="クリックで確定候補に追加 / 解除"
          />
          {groups.length === 0 ? (
            <p className={panelEmptyMessage}>{emptyMessage}</p>
          ) : (
            groups.map(({ group, title, note, items }) => (
              <div key={group} className={styles.recommendationGroup}>
                <h3
                  id={`${recommendationHeadingId}-${group}`}
                  className={styles.recommendationGroupTitle}
                >
                  {title}
                </h3>
                {note ? <p className={helperText}>{note}</p> : null}
                <ul
                  className={styles.sidebarList}
                  aria-labelledby={`${recommendationHeadingId}-${group}`}
                >
                  {items.map((item) => {
                    const selectedCount = item.timeBlocks.filter((block) =>
                      selectedTimeBlocks.some((selected) =>
                        isSameTimeBlock(selected, block),
                      ),
                    ).length;
                    const state =
                      selectedCount === 0
                        ? 'default'
                        : selectedCount === item.timeBlocks.length
                          ? 'selected'
                          : 'partial';

                    return (
                      <li key={item.recommendationId}>
                        <button
                          type="button"
                          className={styles.sidebarItemButton({ state })}
                          aria-pressed={
                            state === 'partial' ? 'mixed' : state === 'selected'
                          }
                          disabled={isPending}
                          onClick={() => onClickRecommendation(item)}
                        >
                          <span className={styles.sidebarItemMeta}>
                            <Badge size="sm" variant="muted">
                              {formatCoverageLabel(item.coverage)}
                            </Badge>
                            <span>{formatCandidateSum(item)}</span>
                            <span
                              className={styles.recommendationCheck}
                              data-state={state}
                              aria-hidden="true"
                            >
                              {state === 'selected' ? (
                                <Check weight="bold" />
                              ) : null}
                              {state === 'partial' ? (
                                <Minus weight="bold" />
                              ) : null}
                            </span>
                          </span>
                          {item.timeBlocks.map((block) => (
                            <span
                              key={block.startAt}
                              className={timeBlockDateTime}
                            >
                              {formatTimeBlockDateTimeRange(block).primary}
                            </span>
                          ))}
                          {item.reasonLabels.length > 0 ? (
                            <span className={styles.sidebarItemMeta}>
                              {item.reasonLabels.join('・')}
                            </span>
                          ) : null}
                        </button>
                        {error?.recommendationId === item.recommendationId ? (
                          <p
                            className={styles.recommendationError}
                            role="alert"
                          >
                            {error.message}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>
      </BrowsePanel>

      <ConfirmTimeBlocksPanel
        timeBlocks={selectedTimeBlocks}
        onRemoveTimeBlock={onRemoveTimeBlock}
        isPending={isPending}
      />
    </div>
  );
};

export type { RecommendationError };
