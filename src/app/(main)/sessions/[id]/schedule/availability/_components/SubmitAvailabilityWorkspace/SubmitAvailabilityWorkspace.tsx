'use client';

import { useId, useOptimistic, useRef, useState, useTransition } from 'react';
import { format } from 'date-fns';
import { ja } from 'date-fns/locale';
import { isNil } from 'ramda';

import {
  AVAILABILITY_SAVE_FAILED_MESSAGE,
  withFailureReason,
} from '../../../failureMessages';
import { findLastSavedAt } from '../../../scheduleConflict';
import { parseAvailabilityDraft } from '../../schema';
import { AvailabilityTimeBlockEditor } from '../AvailabilityTimeBlockEditor';
import { BaseAvailabilityCalendar } from '../BaseAvailabilityCalendar';
import { buildSubmitCalendarDays, calendarLegendItems } from '../calendarDays';
import { SubmitSidebarContent } from '../SubmitSidebarContent';
import { SubmitTimeBlocksPanel } from '../SubmitTimeBlocksPanel';
import { SubmitWorkspaceLayout } from '../SubmitWorkspaceLayout';
import { SubmitWorkspaceStickyBar } from '../SubmitWorkspaceStickyBar';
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
import {
  isLoginExpired,
  type SaveFailure,
  unconfirmedMessage,
} from '@/lib/saveFailureMessage';
import { err, ok, type Result } from '@/types/result';

import type { Route } from 'next';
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
        isResend: boolean,
      ) =>
        | Promise<Result<AvailabilityTimeBlockRow[], SaveFailure>>
        | Result<AvailabilityTimeBlockRow[], SaveFailure>)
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
  startAt: parseTimestamp(block.startAt).toISOString(),
  endAt: parseTimestamp(block.endAt).toISOString(),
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
  const [selectedDate, setSelectedDate] = useState(() => {
    const [upcoming] = getUpcomingTimeBlocks(savedSchedule.timeBlocks);
    return isNil(upcoming) ? new Date() : parseTimestamp(upcoming.startAt);
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<Result<string, string>>();
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const { isKept, isRestored, keepTimeBlocks, removeTimeBlocks } =
    useTimeBlocksDraft({
      name: `session-availability:${workspaceData.sessionId}`,
      summary: AVAILABILITY_SAVE_FAILED_MESSAGE,
      changedNote:
        '保存済みのスケジュールはその間に変わっています。確かめてから保存してください',
      timeBlocks: draftTimeBlocks,
      lastSavedAt: savedSchedule.submittedAt,
      parse: parseAvailabilityDraft,
      onRestore: (timeBlocks) => {
        setDraftTimeBlocks(timeBlocks);
        const [upcoming] = getUpcomingTimeBlocks(timeBlocks);
        if (!isNil(upcoming)) setSelectedDate(parseTimestamp(upcoming.startAt));
      },
    });
  // 保存に失敗すると変更が残るので、応答を待つ間も離れる前に確かめる
  const hasUnkeptChange =
    !isSameTimeBlocks(draftTimeBlocks, savedSchedule.timeBlocks) && !isKept;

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
    saveFeedback?.success === false ? saveFeedback.error : undefined;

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
    setSelectedDate(parseTimestamp(block.startAt));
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
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(draftTimeBlocks),
        async (isResend) =>
          onSaveTimeBlocks(
            draftTimeBlocks,
            savedSchedule.submittedAt,
            isResend,
          ),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setSaveFeedback(err(unconfirmedMessage('スケジュールを保存できた')));
        return;
      }
      if (!result.success && isLoginExpired(result.error)) {
        keepTimeBlocks(saveButtonRef);
        return;
      }
      if (!result.success) {
        setSaveFeedback(
          err(
            withFailureReason(
              AVAILABILITY_SAVE_FAILED_MESSAGE,
              result.error.message,
            ),
          ),
        );
        return;
      }
      removeTimeBlocks();
      setSavedSchedule({
        timeBlocks: draftTimeBlocks,
        submittedAt: findLastSavedAt(result.data),
      });

      markSessionListsDirty();
      setSaveFeedback(ok('スケジュールを保存しました。'));
    });
  };

  return (
    <>
      <LeaveGuard isDirty={hasUnkeptChange} />
      <SubmitWorkspaceLayout
        heading={heading}
        mobileSidebarOpen={mobileSidebarOpen}
        onMobileSidebarOpenChange={setMobileSidebarOpen}
        calendarSection={
          <BaseAvailabilityCalendar
            // 戻した時間帯の月から表示し直す
            key={isRestored ? 'restored' : 'initial'}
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
                <BrowsePanelHeader id={editorHeadingId} title={editorTitle} />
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
            primaryActionRef={saveButtonRef}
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
