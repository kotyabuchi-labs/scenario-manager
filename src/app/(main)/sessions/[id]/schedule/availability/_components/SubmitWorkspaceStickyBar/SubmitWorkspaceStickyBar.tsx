import { stickySummaryStrong } from '../styles';
import { calcSelectedTimeBlocksTotalMinutes } from '../timeBlockPresentation';
import { WorkspaceStickyBar } from '../WorkspaceStickyBar';

import { formatMinutesLabel } from '@/lib/availability/timeBlockUtils';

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
  primaryActionRef,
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
      primaryActionRef={primaryActionRef}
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
