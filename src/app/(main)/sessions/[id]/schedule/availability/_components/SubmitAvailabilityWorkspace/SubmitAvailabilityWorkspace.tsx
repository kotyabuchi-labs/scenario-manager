'use client';

import { useId, useOptimistic, useState, useTransition } from 'react';
import { format } from 'date-fns';
import { ja } from 'date-fns/locale';

import { findLastSavedAt } from '../../../scheduleConflict';
import { AvailabilityTimeBlockEditor } from '../AvailabilityTimeBlockEditor';
import { BaseAvailabilityCalendar } from '../BaseAvailabilityCalendar';
import { buildSubmitCalendarDays, calendarLegendItems } from '../calendarDays';
import { LeaveGuard } from '../LeaveGuard';
import { SubmitSidebarContent } from '../SubmitSidebarContent';
import { SubmitTimeBlocksPanel } from '../SubmitTimeBlocksPanel';
import { SubmitWorkspaceLayout } from '../SubmitWorkspaceLayout';
import { SubmitWorkspaceStickyBar } from '../SubmitWorkspaceStickyBar';
import { sectionStack } from '../styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { BrowsePanelHeader } from '@/components/blocks/BrowsePanel';
import {
  hasNewPastTimeBlock,
  isOverlappingTimeBlock,
  isSameTimeBlock,
  isSameTimeBlocks,
  PAST_TIME_BLOCK_MESSAGE,
  sortTimeBlocksByStart,
} from '@/lib/availability/timeBlockUtils';
import { jst } from '@/lib/jst';
import { err, ok, type Result } from '@/types/result';

import type { Route } from 'next';
import type { ActionFailure } from '@/lib/actionFailure';
import type { LastSavedAt } from '../../../scheduleConflict';
import type {
  AvailabilityTimeBlockInput,
  AvailabilityTimeBlockRow,
  AvailabilityWorkspaceData,
} from '../../interface';
import type { WorkspaceHeading } from '../workspaceLayoutProps';

type SubmitAvailabilityWorkspaceProps = {
  heading?: WorkspaceHeading | undefined;
  workspaceData: AvailabilityWorkspaceData;
  cancelHref: Route<string>;
  onSaveTimeBlocks?:
    | ((
        timeBlocks: AvailabilityTimeBlockInput[],
        lastSavedAt: LastSavedAt,
      ) =>
        | Promise<Result<AvailabilityTimeBlockRow[], ActionFailure>>
        | Result<AvailabilityTimeBlockRow[], ActionFailure>)
    | undefined;
};

const validateNonOverlappingInsert = (
  currentTimeBlocks: AvailabilityTimeBlockInput[],
  nextTimeBlock: AvailabilityTimeBlockInput,
): Result<AvailabilityTimeBlockInput[]> => {
  const hasOverlapOrDuplicate = currentTimeBlocks.some(
    (block) =>
      isSameTimeBlock(block, nextTimeBlock) ||
      isOverlappingTimeBlock(block, nextTimeBlock),
  );
  if (hasOverlapOrDuplicate) {
    return err(new Error('既存のスケジュールと時間が重複しています'));
  }

  return {
    success: true,
    data: sortTimeBlocksByStart([...currentTimeBlocks, nextTimeBlock]),
  };
};

const toTimeBlockInput = (
  block: AvailabilityTimeBlockInput,
): AvailabilityTimeBlockInput => ({
  startAt: new Date(block.startAt).toISOString(),
  endAt: new Date(block.endAt).toISOString(),
});

export const SubmitAvailabilityWorkspace = ({
  heading,
  workspaceData,
  cancelHref,
  onSaveTimeBlocks,
}: SubmitAvailabilityWorkspaceProps) => {
  const editorHeadingId = useId();
  const [savedSchedule, setSavedSchedule] = useState(() => ({
    timeBlocks: sortTimeBlocksByStart(
      workspaceData.myAvailabilityTimeBlocks.map(toTimeBlockInput),
    ),
    submittedAt: workspaceData.myLastSubmittedAt,
  }));
  const [optimisticTimeBlocks, setOptimisticTimeBlocks] = useOptimistic(
    savedSchedule.timeBlocks,
  );
  const [draftTimeBlocks, setDraftTimeBlocks] = useState(
    savedSchedule.timeBlocks,
  );
  const [selectedDate, setSelectedDate] = useState(() =>
    savedSchedule.timeBlocks[0]
      ? new Date(savedSchedule.timeBlocks[0].startAt)
      : new Date(),
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<Result<string, string>>();
  const [isPending, startTransition] = useTransition();

  const isDirty = !isSameTimeBlocks(draftTimeBlocks, optimisticTimeBlocks);
  const submittedStatus = savedSchedule.submittedAt
    ? `${format(savedSchedule.submittedAt, 'M月d日', jst)}に提出済み`
    : '未提出';
  const statusText = saveFeedback?.success
    ? saveFeedback.data
    : !saveFeedback && !isPending
      ? isDirty
        ? '未保存の変更があります'
        : submittedStatus
      : undefined;
  const errorText =
    saveFeedback?.success === false
      ? `スケジュールを保存できませんでした。${saveFeedback.error}`
      : undefined;

  const editorTitle = `${format(selectedDate, 'M月d日（EEE）', { ...jst, locale: ja })}に追加`;
  const days = buildSubmitCalendarDays(
    draftTimeBlocks,
    workspaceData.otherUserAvailabilityTimeBlocks,
  );

  const addTimeBlock = (block: AvailabilityTimeBlockInput) => {
    if (hasNewPastTimeBlock([block], savedSchedule.timeBlocks)) {
      return { ok: false as const, message: PAST_TIME_BLOCK_MESSAGE };
    }
    const result = validateNonOverlappingInsert(draftTimeBlocks, block);
    if (!result.success) {
      return { ok: false as const, message: result.error.message };
    }

    setDraftTimeBlocks(result.data);
    setSelectedDate(new Date(block.startAt));
    setSaveFeedback(undefined);
    return { ok: true as const };
  };

  const toggleTimeBlock = (block: AvailabilityTimeBlockInput) => {
    const normalizedBlock = toTimeBlockInput(block);
    if (
      draftTimeBlocks.some((current) =>
        isSameTimeBlock(current, normalizedBlock),
      )
    ) {
      setDraftTimeBlocks((current) =>
        current.filter((item) => !isSameTimeBlock(item, normalizedBlock)),
      );
      setSaveFeedback(undefined);
      return { ok: true as const };
    }
    return addTimeBlock(normalizedBlock);
  };

  const handleSave = () => {
    if (!isDirty || isPending || !onSaveTimeBlocks) return;

    setSaveFeedback(undefined);
    startTransition(async () => {
      setOptimisticTimeBlocks(draftTimeBlocks);
      try {
        const result = await onSaveTimeBlocks(
          draftTimeBlocks,
          savedSchedule.submittedAt,
        );
        if (!result.success) {
          setSaveFeedback(err(result.error.message));
          return;
        }
        setSavedSchedule({
          timeBlocks: draftTimeBlocks,
          submittedAt: findLastSavedAt(result.data),
        });
      } catch {
        setSaveFeedback(err('再度お試しください。'));
        return;
      }

      markSessionListsDirty();
      setSaveFeedback(ok('スケジュールを保存しました。'));
    });
  };

  return (
    <>
      {/* 保存に失敗すると変更が残るので、応答を待つ間も離れる前に確かめる */}
      <LeaveGuard
        isDirty={!isSameTimeBlocks(draftTimeBlocks, savedSchedule.timeBlocks)}
      />
      <SubmitWorkspaceLayout
        heading={heading}
        mobileSidebarOpen={mobileSidebarOpen}
        onMobileSidebarOpenChange={setMobileSidebarOpen}
        calendarSection={
          <BaseAvailabilityCalendar
            selectedDate={selectedDate}
            onSelectDate={(date) => {
              if (date) setSelectedDate(date);
            }}
            days={days}
            legendItems={Object.values(calendarLegendItems.submit)}
            legendLabel="スケジュールの凡例"
            title="スケジュールカレンダー"
          />
        }
        selectedTimeBlocksSection={
          <div className={sectionStack}>
            <AvailabilityTimeBlockEditor
              labelledBy={editorHeadingId}
              header={
                <BrowsePanelHeader
                  id={editorHeadingId}
                  title={editorTitle}
                  description="30分単位 / 日跨ぎ可"
                />
              }
              actionLabel="スケジュールを追加"
              actionPlacement="below"
              showTimeControls
              selectedDate={selectedDate}
              onAddTimeBlock={addTimeBlock}
              isPending={isPending}
            />
            <SubmitTimeBlocksPanel
              timeBlocks={draftTimeBlocks}
              isPending={isPending}
              onRemoveTimeBlock={(index) => {
                setDraftTimeBlocks((prev) =>
                  prev.filter((_, currentIndex) => currentIndex !== index),
                );
                setSaveFeedback(undefined);
              }}
            />
          </div>
        }
        sidebarSection={
          <SubmitSidebarContent
            key={format(selectedDate, 'yyyy-MM-dd', jst)}
            selectedDate={selectedDate}
            members={workspaceData.members}
            myTimeBlocks={draftTimeBlocks}
            otherUserTimeBlocks={workspaceData.otherUserAvailabilityTimeBlocks}
            withdrawnMembers={workspaceData.withdrawnMembers}
            onClickTimeBlock={toggleTimeBlock}
            disabled={isPending}
          />
        }
        stickyBar={
          <SubmitWorkspaceStickyBar
            timeBlocks={draftTimeBlocks}
            primaryActionLabel={isPending ? '保存中...' : '提出を保存'}
            onPrimaryAction={handleSave}
            primaryDisabled={isPending || !isDirty || !onSaveTimeBlocks}
            cancelHref={cancelHref}
            statusText={statusText}
            errorText={errorText}
            sidebarToggleLabel="他の人のスケジュール"
            onToggleSidebar={() => setMobileSidebarOpen((open) => !open)}
            sidebarOpen={mobileSidebarOpen}
          />
        }
      />
    </>
  );
};
