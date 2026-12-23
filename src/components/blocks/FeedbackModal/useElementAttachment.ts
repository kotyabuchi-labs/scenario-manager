import { useState } from 'react';

import type { DescribedElement } from './elementPicker/describeElement';
import type { FeedbackElement } from './schema';

/** 画面の要素を選んで添える流れ（選ぶ → 添える → 外す） */
export const useElementAttachment = (
  onChange: (element: FeedbackElement | null) => void,
) => {
  const [isPicking, setIsPicking] = useState(false);

  return {
    isPicking,
    handleStart: () => setIsPicking(true),
    handleCancel: () => setIsPicking(false),
    handlePick: ({ description }: DescribedElement) => {
      setIsPicking(false);
      onChange({ ...description, image: null });
    },
    handleRemove: () => onChange(null),
  };
};
