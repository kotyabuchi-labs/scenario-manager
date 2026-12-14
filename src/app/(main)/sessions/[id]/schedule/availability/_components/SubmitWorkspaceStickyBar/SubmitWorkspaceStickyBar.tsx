import { stickySummaryStrong } from '../styles';
import {
  calcSelectedTimeBlocksTotalMinutes,
  formatMinutesLabel,
} from '../timeBlockPresentation';
import { WorkspaceStickyBar } from '../WorkspaceStickyBar';

import type { ComponentProps } from 'react';
import type { AvailabilityTimeBlockInput } from '../../interface';

type SubmitWorkspaceStickyBarProps = Omit<
  ComponentProps<typeof WorkspaceStickyBar>,
  'summary'
> & {
  timeBlocks: AvailabilityTimeBlockInput[];
};

export const SubmitWorkspaceStickyBar = ({
  timeBlocks,
  primaryActionLabel,
  onPrimaryAction,
  primaryDisabled,
  cancelHref,
  statusText,
  errorText,
  sidebarToggleLabel,
  onToggleSidebar,
  sidebarOpen,
}: SubmitWorkspaceStickyBarProps) => {
  const totalMinutes = calcSelectedTimeBlocksTotalMinutes(timeBlocks);

  return (
    <WorkspaceStickyBar
      primaryActionLabel={primaryActionLabel}
      onPrimaryAction={onPrimaryAction}
      primaryDisabled={primaryDisabled}
      cancelHref={cancelHref}
      statusText={statusText}
      errorText={errorText}
      sidebarToggleLabel={sidebarToggleLabel}
      onToggleSidebar={onToggleSidebar}
      sidebarOpen={sidebarOpen}
      summary={
        <div className={stickySummaryStrong} aria-live="polite">
          合計 {formatMinutesLabel(totalMinutes)} / {timeBlocks.length}件
        </div>
      }
    />
  );
};
