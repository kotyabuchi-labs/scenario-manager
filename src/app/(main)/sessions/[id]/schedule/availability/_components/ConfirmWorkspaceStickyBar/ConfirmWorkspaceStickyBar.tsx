import { isNil } from 'ramda';

import { stickySummaryStrong } from '../styles';
import {
  calcSelectedTimeBlocksTotalMinutes,
  getProgressStatus,
} from '../timeBlockPresentation';
import { WorkspaceStickyBar } from '../WorkspaceStickyBar';
import * as styles from './styles';

import { Badge } from '@/components/elements/badge';
import { formatMinutesLabel } from '@/lib/availability/timeBlockUtils';

import type { ComponentProps } from 'react';
import type { AvailabilityTimeBlockInput } from '../../interface';

type ConfirmWorkspaceStickyBarProps = Omit<
  ComponentProps<typeof WorkspaceStickyBar>,
  'summary'
> & {
  timeBlocks: AvailabilityTimeBlockInput[];
  minPlaytimeMinutes: number | null;
};

const PROGRESS_LABELS = {
  neutral: '最低時間未設定',
  success: '最低時間達成',
  warning: '時間不足',
};

export const ConfirmWorkspaceStickyBar = ({
  timeBlocks,
  minPlaytimeMinutes,
  primaryActionLabel,
  onPrimaryAction,
  primaryActionRef,
  primaryDisabled,
  cancelHref,
  statusText,
  errorText,
  sidebarToggleLabel,
  onToggleSidebar,
  sidebarOpen,
}: ConfirmWorkspaceStickyBarProps) => {
  const totalMinutes = calcSelectedTimeBlocksTotalMinutes(timeBlocks);
  const isUnselected = timeBlocks.length === 0;
  const progressStatus = isUnselected
    ? 'neutral'
    : getProgressStatus(totalMinutes, minPlaytimeMinutes);

  const progressLabel = isUnselected
    ? '未選択'
    : PROGRESS_LABELS[progressStatus];

  return (
    <WorkspaceStickyBar
      primaryActionLabel={primaryActionLabel}
      onPrimaryAction={onPrimaryAction}
      primaryActionRef={primaryActionRef}
      primaryDisabled={primaryDisabled}
      cancelHref={cancelHref}
      statusText={statusText}
      errorText={errorText}
      sidebarToggleLabel={sidebarToggleLabel}
      onToggleSidebar={onToggleSidebar}
      sidebarOpen={sidebarOpen}
      summary={
        <div className={styles.stickySummaryRow} aria-live="polite">
          <div className={styles.stickySummaryText}>
            <span>
              選択中{' '}
              <strong className={stickySummaryStrong}>
                {formatMinutesLabel(totalMinutes)}
              </strong>
              {isNil(minPlaytimeMinutes)
                ? ''
                : ` / 最低 ${formatMinutesLabel(minPlaytimeMinutes)}`}
            </span>
          </div>
          <Badge variant={progressStatus}>{progressLabel}</Badge>
        </div>
      }
    />
  );
};
