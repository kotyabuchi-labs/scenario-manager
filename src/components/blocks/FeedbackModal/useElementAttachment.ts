import { useEffect, useEffectEvent, useState } from 'react';
import { isNil } from 'ramda';

import { captureElementImage } from './elementPicker/captureElementImage';

import type { DescribedElement } from './elementPicker/describeElement';
import type { FeedbackElement } from './schema';

/** 画面の要素を選んで添える流れ（選ぶ → 見た目を画像にする → 外す） */
export const useElementAttachment = (
  onChange: (element: FeedbackElement | null) => void,
) => {
  const [isPicking, setIsPicking] = useState(false);
  // 見た目の画像を作っている要素
  const [capturing, setCapturing] = useState<DescribedElement | null>(null);

  const handleCaptured = useEffectEvent(
    ({ description }: DescribedElement, image: File | null) => {
      onChange({ ...description, image });
      setCapturing(null);
    },
  );

  useEffect(() => {
    if (isNil(capturing)) return;

    // 外す・選び直す・閉じるのあとにできた画像は使わない
    let isCurrent = true;
    const capture = async () => {
      const image = await captureElementImage(capturing.element);
      if (isCurrent) handleCaptured(capturing, image);
    };
    void capture();
    return () => {
      isCurrent = false;
    };
  }, [capturing]);

  return {
    isPicking,
    isPreparing: !isNil(capturing),
    handleStart: () => setIsPicking(true),
    handleCancel: () => setIsPicking(false),
    handlePick: (picked: DescribedElement) => {
      setIsPicking(false);
      onChange({ ...picked.description, image: null });
      setCapturing(picked);
    },
    handleRemove: () => {
      setCapturing(null);
      onChange(null);
    },
  };
};
