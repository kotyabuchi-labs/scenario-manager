import * as editorStyles from './AvailabilityTimeBlockEditor/styles';
import * as calendarStyles from './BaseAvailabilityCalendar/styles';
import * as dayTimelineStyles from './DayTimeline/styles';
import * as submitStyles from './SubmitWorkspaceLayout/styles';
import { loadingCalendarNext, sectionStack } from './styles';
import * as workspaceStyles from './WorkspaceLayoutFrame/styles';
import * as stickyStyles from './WorkspaceStickyBar/styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import * as calendarGridStyles from '@/components/blocks/ScheduleCalendar/styles';
import { Skeleton } from '@/components/elements/skeleton';
import { token } from '@/styled-system/tokens';

const DAYS_OF_WEEK = [0, 1, 2, 3, 4, 5, 6];
const WEEKS = [0, 1, 2, 3, 4];
const TIME_FIELDS = ['start', 'end'];
const ROWS = ['first', 'second', 'third'];

type ScheduleWorkspaceSkeletonProps = {
  mode: 'submit' | 'confirm';
};

export const ScheduleWorkspaceSkeleton = ({
  mode,
}: ScheduleWorkspaceSkeletonProps) => {
  const isConfirm = mode === 'confirm';
  const panelButtonHeight = token('sizes.control.sm');
  const primaryButtonHeight = token('sizes.control.md');

  const calendar = (
    <BrowsePanel>
      <div className={calendarStyles.calendarShell}>
        <Skeleton width={160} height={20} withA11y={false} />
        <div className={calendarStyles.calendarLegend}>
          <Skeleton width={64} height={12} withA11y={false} />
          <Skeleton width={72} height={12} withA11y={false} />
          <Skeleton width={56} height={12} withA11y={false} />
        </div>
        <div className={calendarGridStyles.calendar_month}>
          <Skeleton
            variant="rectangle"
            width={panelButtonHeight}
            height={panelButtonHeight}
            withA11y={false}
          />
          <div className={calendarGridStyles.calendar_month_caption}>
            <Skeleton width={96} height={20} withA11y={false} />
          </div>
          <Skeleton
            className={loadingCalendarNext}
            variant="rectangle"
            width={panelButtonHeight}
            height={panelButtonHeight}
            withA11y={false}
          />
          <div className={calendarGridStyles.calendar_month_grid}>
            <div className={calendarGridStyles.calendar_weekdays}>
              {DAYS_OF_WEEK.map((day) => (
                <div key={day} className={calendarGridStyles.calendar_weekday}>
                  <Skeleton width={16} height={12} withA11y={false} />
                </div>
              ))}
            </div>
            <div className={calendarGridStyles.calendar_weeks}>
              {WEEKS.map((week) => (
                <div key={week} className={calendarGridStyles.calendar_week}>
                  {DAYS_OF_WEEK.map((day) => (
                    <div key={day} className={calendarGridStyles.calendar_day}>
                      <Skeleton
                        variant="rectangle"
                        height="auto"
                        withA11y={false}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </BrowsePanel>
  );

  const editor = (
    <BrowsePanel>
      <div className={sectionStack}>
        <Skeleton width={144} height={20} withA11y={false} />
        <div
          className={isConfirm ? editorStyles.inlineForm : editorStyles.form}
        >
          <div
            className={
              isConfirm ? editorStyles.inlineFields : editorStyles.fields
            }
          >
            {TIME_FIELDS.map((field) => (
              <div key={field} className={editorStyles.fieldLabel}>
                <Skeleton width={64} height={12} withA11y={false} />
                {isConfirm ? (
                  <Skeleton variant="rectangle" height={36} withA11y={false} />
                ) : (
                  <div className={editorStyles.inputRow}>
                    <Skeleton
                      variant="rectangle"
                      width={24}
                      height={24}
                      withA11y={false}
                    />
                    <Skeleton
                      variant="rectangle"
                      height={36}
                      withA11y={false}
                    />
                    <Skeleton
                      variant="rectangle"
                      width={24}
                      height={24}
                      withA11y={false}
                    />
                  </div>
                )}
              </div>
            ))}
            {isConfirm ? (
              <Skeleton
                variant="rectangle"
                width={56}
                height={primaryButtonHeight}
                withA11y={false}
              />
            ) : null}
          </div>
          {isConfirm ? null : (
            <Skeleton
              variant="rectangle"
              height={primaryButtonHeight}
              withA11y={false}
            />
          )}
        </div>
      </div>
    </BrowsePanel>
  );

  const selectedTimeBlocks = (
    <BrowsePanel>
      <div className={sectionStack}>
        <Skeleton width={128} height={20} withA11y={false} />
        <Skeleton width="80%" withA11y={false} />
      </div>
    </BrowsePanel>
  );

  const timeline = (
    <BrowsePanel>
      <div className={sectionStack}>
        <Skeleton width={192} height={20} withA11y={false} />
        <div className={dayTimelineStyles.dayTimeline_frame}>
          <div className={dayTimelineStyles.dayTimeline_names}>
            {ROWS.map((row) => (
              <div
                key={row}
                className={dayTimelineStyles.dayTimeline_name({
                  tone: 'required',
                })}
              >
                <Skeleton width={72} withA11y={false} />
              </div>
            ))}
          </div>
          <div className={dayTimelineStyles.dayTimeline_lanes}>
            {ROWS.map((row) => (
              <div key={row} className={dayTimelineStyles.dayTimeline_lane}>
                <div className={dayTimelineStyles.dayTimeline_track}>
                  <Skeleton
                    variant="rectangle"
                    width="55%"
                    height={24}
                    withA11y={false}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </BrowsePanel>
  );

  return (
    <div className={workspaceStyles.workspace}>
      <div className={workspaceStyles.workspaceMain}>
        <div className={workspaceStyles.workspaceHeading}>
          <Skeleton
            variant="rectangle"
            width={token('sizes.45')}
            height={token('sizes.8')}
            withA11y={false}
          />
          <div className={workspaceStyles.workspaceTitleRow}>
            <Skeleton
              width={token(isConfirm ? 'sizes.45' : 'sizes.48')}
              height={token('sizes.8')}
              withA11y={false}
            />
            <Skeleton
              width={token('sizes.70')}
              height={token('sizes.5')}
              withA11y={false}
            />
          </div>
        </div>
        <div
          className={isConfirm ? sectionStack : submitStyles.workspacePanels}
        >
          {calendar}
          <div className={sectionStack}>
            {isConfirm ? timeline : null}
            {editor}
            {isConfirm ? null : selectedTimeBlocks}
          </div>
        </div>

        <div className={stickyStyles.stickyBar}>
          <div className={stickyStyles.stickyBarInner}>
            <div className={stickyStyles.stickySummary}>
              <Skeleton width={128} withA11y={false} />
            </div>
            <div className={stickyStyles.stickyActions}>
              <Skeleton
                className={stickyStyles.mobileOnly}
                variant="rectangle"
                width={96}
                height={panelButtonHeight}
                withA11y={false}
              />
              <Skeleton
                variant="rectangle"
                width={72}
                height={primaryButtonHeight}
                withA11y={false}
              />
              <Skeleton
                variant="rectangle"
                width={88}
                height={primaryButtonHeight}
                withA11y={false}
              />
            </div>
          </div>
        </div>
      </div>

      <aside className={workspaceStyles.desktopSidebar}>
        <div className={sectionStack}>
          <BrowsePanel>
            <div className={sectionStack}>
              <Skeleton width={160} height={20} withA11y={false} />
              <Skeleton width="68%" withA11y={false} />
              {ROWS.map((row) => (
                <Skeleton
                  key={row}
                  variant="rectangle"
                  height={isConfirm ? 64 : 48}
                  withA11y={false}
                />
              ))}
            </div>
          </BrowsePanel>
          {isConfirm ? selectedTimeBlocks : null}
        </div>
      </aside>
    </div>
  );
};
