'use client';

import {
  useId,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from 'react';
import { isSameDay } from 'date-fns';
import { isNil } from 'ramda';

import { parseConfirmScheduleDraft } from '../../../confirm/schema';
import {
  SCHEDULE_CONFIRM_FAILED_MESSAGE,
  withFailureReason,
} from '../../../failureMessages';
import { findLastSavedAt } from '../../../scheduleConflict';
import { AvailabilityTimeBlockEditor } from '../AvailabilityTimeBlockEditor';
import { BaseAvailabilityCalendar } from '../BaseAvailabilityCalendar';
import { ConfirmSidebarContent } from '../ConfirmSidebarContent';
import { ConfirmWorkspaceLayout } from '../ConfirmWorkspaceLayout';
import { ConfirmWorkspaceStickyBar } from '../ConfirmWorkspaceStickyBar';
import { buildConfirmCalendarDays, calendarLegendItems } from '../calendarDays';
import { DayTimeline } from '../DayTimeline';
import { sectionStack } from '../styles';
import { useTimeBlocksDraft } from '../useTimeBlocksDraft';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';
import { LeaveGuard } from '@/components/blocks/LeaveGuard';
import {
  getUpcomingTimeBlocks,
  hasNewPastTimeBlock,
  isOverlappingTimeBlock,
  isSameTimeBlock,
  isSameTimeBlocks,
  PAST_TIME_BLOCK_MESSAGE,
  sortTimeBlocksByStart,
} from '@/lib/availability/timeBlockUtils';
import { confirmSave } from '@/lib/confirmSave';
import { parseTimestamp } from '@/lib/dateTime';
import { jst } from '@/lib/jst';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { err, ok, type Result } from '@/types/result';

import type { Route } from 'next';
import type { confirmScheduleTimeBlocksAction } from '../../../confirm/actions';
import type { LastSavedAt } from '../../../scheduleConflict';
import type {
  AvailabilityTimeBlockInput,
  AvailabilityWorkspaceData,
  RecommendationGroup,
  RecommendationItem,
} from '../../interface';
import type { RecommendationError } from '../ConfirmSidebarContent';
import type { WorkspaceHeading } from '../workspaceLayoutProps';

type ConfirmScheduleTimeBlocksResult = Awaited<
  ReturnType<typeof confirmScheduleTimeBlocksAction>
>;

type ConfirmAvailabilityWorkspaceProps = {
  heading?: WorkspaceHeading | undefined;
  workspaceData: AvailabilityWorkspaceData;
  cancelHref: Route<string>;
  recommendationGroups: RecommendationGroup[];
  onConfirmTimeBlocks: (
    timeBlocks: AvailabilityTimeBlockInput[],
    lastSavedAt: LastSavedAt,
    isResend: boolean,
  ) =>
    | Promise<ConfirmScheduleTimeBlocksResult>
    | ConfirmScheduleTimeBlocksResult;
};

const normalizeTimeBlocks = (
  timeBlocks: AvailabilityTimeBlockInput[],
): AvailabilityTimeBlockInput[] =>
  sortTimeBlocksByStart(
    timeBlocks.map((block) => ({
      startAt: parseTimestamp(block.startAt).toISOString(),
      endAt: parseTimestamp(block.endAt).toISOString(),
    })),
  );

const toggleRecommendationTimeBlocks = (
  currentTimeBlocks: AvailabilityTimeBlockInput[],
  item: RecommendationItem,
): Result<AvailabilityTimeBlockInput[]> => {
  const allSelected = item.timeBlocks.every((block) =>
    currentTimeBlocks.some((current) => isSameTimeBlock(current, block)),
  );

  if (allSelected) {
    return {
      success: true,
      data: currentTimeBlocks.filter(
        (current) =>
          !item.timeBlocks.some((block) => isSameTimeBlock(current, block)),
      ),
    };
  }

  const timeBlocksToAdd = item.timeBlocks.filter(
    (block) =>
      !currentTimeBlocks.some((current) => isSameTimeBlock(current, block)),
  );

  for (const nextBlock of timeBlocksToAdd) {
    const overlaps = currentTimeBlocks.some(
      (current) =>
        !isSameTimeBlock(current, nextBlock) &&
        isOverlappingTimeBlock(current, nextBlock),
    );
    if (overlaps) {
      return err(
        new Error('選択中の日程と時間が重複するため、この候補は追加できません'),
      );
    }
  }

  return {
    success: true,
    data: normalizeTimeBlocks([...currentTimeBlocks, ...timeBlocksToAdd]),
  };
};

export const ConfirmAvailabilityWorkspace = ({
  heading,
  workspaceData,
  cancelHref,
  recommendationGroups,
  onConfirmTimeBlocks,
}: ConfirmAvailabilityWorkspaceProps) => {
  const calendarHeadingId = useId();
  const editorHeadingId = useId();
  const [savedTimeBlocks, setSavedTimeBlocks] = useState(() =>
    normalizeTimeBlocks(workspaceData.confirmedScheduleTimeBlocks),
  );
  const [lastSavedAt, setLastSavedAt] = useState(() =>
    findLastSavedAt(workspaceData.confirmedScheduleTimeBlocks),
  );
  const [selectedTimeBlocks, setSelectedTimeBlocks] = useState(savedTimeBlocks);
  const [selectedDate, setSelectedDate] = useState(() => {
    const firstBlock =
      getUpcomingTimeBlocks(selectedTimeBlocks)[0] ??
      recommendationGroups.find((group) => group.items.length > 0)?.items[0]
        ?.timeBlocks[0] ??
      // 再調整中に残っている過ぎた日は遊んだ日なので、これから決める日として開かない
      (workspaceData.isRescheduling ? undefined : selectedTimeBlocks[0]);
    return isNil(firstBlock) ? new Date() : parseTimestamp(firstBlock.startAt);
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [confirmFeedback, setConfirmFeedback] =
    useState<Result<string, string>>();
  const [feedback, setOptimisticFeedback] = useOptimistic(confirmFeedback);
  const [recommendationError, setRecommendationError] =
    useState<RecommendationError>();
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const { isKept, isRestored, keepTimeBlocks, removeTimeBlocks } =
    useTimeBlocksDraft({
      name: `session-schedule:${workspaceData.sessionId}`,
      summary: SCHEDULE_CONFIRM_FAILED_MESSAGE,
      changedNote:
        '確定日程はその間に変わっています。確かめてから確定してください',
      timeBlocks: selectedTimeBlocks,
      lastSavedAt,
      parse: parseConfirmScheduleDraft,
      onRestore: (timeBlocks) => {
        setSelectedTimeBlocks(normalizeTimeBlocks(timeBlocks));
        const [first] = timeBlocks;
        if (!isNil(first)) setSelectedDate(parseTimestamp(first.startAt));
      },
    });

  const isDirty = !isSameTimeBlocks(selectedTimeBlocks, savedTimeBlocks);
  const days = buildConfirmCalendarDays(workspaceData, selectedTimeBlocks);
  const { myAvailabilityTimeBlocks, otherUserAvailabilityTimeBlocks } =
    workspaceData;
  const availabilityTimeBlocks = useMemo(
    () => [...myAvailabilityTimeBlocks, ...otherUserAvailabilityTimeBlocks],
    [myAvailabilityTimeBlocks, otherUserAvailabilityTimeBlocks],
  );

  const updateSelection = (nextBlocks: AvailabilityTimeBlockInput[]) => {
    setSelectedTimeBlocks(nextBlocks);
    setConfirmFeedback(undefined);
    setRecommendationError(undefined);
  };

  const addTimeBlock = (
    block: AvailabilityTimeBlockInput,
  ): { ok: true } | { ok: false; message: string } => {
    if (hasNewPastTimeBlock([block], savedTimeBlocks)) {
      return { ok: false, message: PAST_TIME_BLOCK_MESSAGE };
    }
    const hasOverlap = selectedTimeBlocks.some((current) =>
      isOverlappingTimeBlock(current, block),
    );
    if (hasOverlap) {
      return { ok: false, message: '選択中の日程と時間が重複しています' };
    }

    updateSelection(sortTimeBlocksByStart([...selectedTimeBlocks, block]));
    setSelectedDate(parseTimestamp(block.startAt));
    return { ok: true };
  };

  const handleToggleRecommendation = (item: RecommendationItem) => {
    const result = toggleRecommendationTimeBlocks(selectedTimeBlocks, item);
    if (!result.success) {
      setRecommendationError({
        recommendationId: item.recommendationId,
        message: result.error.message,
      });
      return;
    }
    // 外すだけのときは、過ぎた時間帯が残っていても止めない
    if (
      result.data.length > selectedTimeBlocks.length &&
      hasNewPastTimeBlock(item.timeBlocks, savedTimeBlocks)
    ) {
      setRecommendationError({
        recommendationId: item.recommendationId,
        message: PAST_TIME_BLOCK_MESSAGE,
      });
      return;
    }

    updateSelection(result.data);
    const firstTimeBlock = item.timeBlocks[0];
    if (!isNil(firstTimeBlock)) {
      setSelectedDate(parseTimestamp(firstTimeBlock.startAt));
    }
  };

  const handleConfirm = () => {
    setConfirmFeedback(undefined);
    startTransition(async () => {
      setOptimisticFeedback(ok('日程を確定しています。'));
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(selectedTimeBlocks),
        async (isResend) =>
          onConfirmTimeBlocks(selectedTimeBlocks, lastSavedAt, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setConfirmFeedback(err(unconfirmedMessage('日程を確定できた')));
        return;
      }
      if (!result.success && isLoginExpired(result.error)) {
        keepTimeBlocks(confirmButtonRef);
        return;
      }
      if (!result.success) {
        setConfirmFeedback(
          err(
            withFailureReason(
              SCHEDULE_CONFIRM_FAILED_MESSAGE,
              result.error.message,
            ),
          ),
        );
        return;
      }
      removeTimeBlocks();
      setLastSavedAt(findLastSavedAt(result.data));
      setSavedTimeBlocks(selectedTimeBlocks);
      markSessionListsDirty();
      setConfirmFeedback(ok('確定日程を保存しました。'));
    });
  };

  const selectedDateRecommendationCount = recommendationGroups
    .flatMap((group) => group.items)
    .filter((item) =>
      item.timeBlocks.some((block) =>
        isSameDay(block.startAt, selectedDate, jst),
      ),
    ).length;

  return (
    <>
      <LeaveGuard isDirty={isDirty && !isKept} />
      <ConfirmWorkspaceLayout
        heading={heading}
        mobileSidebarOpen={mobileSidebarOpen}
        onMobileSidebarOpenChange={setMobileSidebarOpen}
        calendarSection={
          <BaseAvailabilityCalendar
            // 戻した日程の月から表示し直す
            key={isRestored ? 'restored' : 'initial'}
            selectedDate={selectedDate}
            onSelectDate={(date) => {
              if (!isNil(date)) {
                setSelectedDate(date);
              }
            }}
            days={days}
            legendItems={Object.values(calendarLegendItems.confirm)}
            legendLabel="参加できる必須参加者の凡例"
            headingId={calendarHeadingId}
            title="日程確定カレンダー"
          />
        }
        selectedTimeBlocksSection={
          <div className={sectionStack}>
            <DayTimeline
              date={selectedDate}
              members={workspaceData.members}
              blocks={availabilityTimeBlocks}
              withdrawnMembers={workspaceData.withdrawnMembers}
            />
            <AvailabilityTimeBlockEditor
              selectedDate={selectedDate}
              onAddTimeBlock={addTimeBlock}
              isPending={isPending}
              labelledBy={editorHeadingId}
              header={
                <BrowsePanelHeader id={editorHeadingId} title="日程を追加" />
              }
              actionLabel="追加"
              actionPlacement="inline"
            />
          </div>
        }
        sidebarSection={
          <ConfirmSidebarContent
            groups={recommendationGroups}
            selectedTimeBlocks={selectedTimeBlocks}
            onClickRecommendation={handleToggleRecommendation}
            onRemoveTimeBlock={(index) =>
              updateSelection(
                selectedTimeBlocks.filter(
                  (_, currentIndex) => currentIndex !== index,
                ),
              )
            }
            submittedCount={
              workspaceData.members.filter(({ hasSubmitted }) => hasSubmitted)
                .length
            }
            memberCount={workspaceData.members.length}
            isPending={isPending}
            error={recommendationError}
          />
        }
        stickyBar={
          <ConfirmWorkspaceStickyBar
            timeBlocks={selectedTimeBlocks}
            minPlaytimeMinutes={workspaceData.minPlaytimeMinutes}
            primaryActionLabel={isPending ? '確定中...' : '日程を確定'}
            onPrimaryAction={handleConfirm}
            primaryActionRef={confirmButtonRef}
            primaryDisabled={isPending || selectedTimeBlocks.length === 0}
            cancelHref={cancelHref}
            statusText={feedback?.success ? feedback.data : undefined}
            errorText={feedback?.success === false ? feedback.error : undefined}
            sidebarToggleLabel={`おすすめ (${selectedDateRecommendationCount})`}
            onToggleSidebar={() => setMobileSidebarOpen((open) => !open)}
            sidebarOpen={mobileSidebarOpen}
          />
        }
      />
    </>
  );
};
