import { useState } from 'react';
import { isNil } from 'ramda';

import { useFormDraft } from '@/hooks/useFormDraft';
import { isSameTimeBlocks } from '@/lib/availability/timeBlockUtils';

import type { RefObject } from 'react';
import type { LastSavedAt } from '../../scheduleConflict';
import type { AvailabilityTimeBlockInput } from '../interface';

type TimeBlocksDraft = {
  timeBlocks: AvailabilityTimeBlockInput[];
  /** 選んだときに見ていた、最後の保存日時。戻すときに、ほかで保存されたかを見分ける */
  lastSavedAt: LastSavedAt;
};

type TimeBlocksDraftOptions = TimeBlocksDraft & {
  name: string;
  /** 保存できなかったときに、ログインの案内に添える文 */
  summary: string;
  /** 残している間に、ほかで保存されていたときの知らせ */
  changedNote: string;
  parse: (value: unknown) => TimeBlocksDraft | undefined;
  onRestore: (timeBlocks: AvailabilityTimeBlockInput[]) => void;
};

/** スケジュールの提出と日程の確定で、ログインが切れて保存できなかった時間帯を残し、ログインし直したら戻す。 */
export const useTimeBlocksDraft = ({
  name,
  summary,
  changedNote,
  timeBlocks,
  lastSavedAt,
  parse,
  onRestore,
}: TimeBlocksDraftOptions) => {
  const [keptTimeBlocks, setKeptTimeBlocks] =
    useState<AvailabilityTimeBlockInput[]>();
  const [isRestored, setIsRestored] = useState(false);
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name,
    parse,
    getNote: (draft) =>
      draft.lastSavedAt === lastSavedAt ? undefined : changedNote,
    onRestore: (draft) => {
      onRestore(draft.timeBlocks);
      setIsRestored(true);
    },
  });

  const keepTimeBlocks = (finalFocusRef: RefObject<HTMLElement | null>) => {
    const isKept = keepDraftForLogin(
      summary,
      { timeBlocks, lastSavedAt },
      finalFocusRef,
    );
    if (isKept) setKeptTimeBlocks(timeBlocks);
  };
  const removeTimeBlocks = () => {
    removeDraft();
    setKeptTimeBlocks(undefined);
  };

  return {
    /** いまの時間帯がブラウザーに残っていて、画面を離れても失われないか */
    isKept:
      !isNil(keptTimeBlocks) && isSameTimeBlocks(timeBlocks, keptTimeBlocks),
    isRestored,
    keepTimeBlocks,
    removeTimeBlocks,
  };
};
