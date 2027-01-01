'use client';

import { useState } from 'react';

type CopyResult = 'success' | 'error';

/** 文字列をクリップボードに入れ、結果を表示用に持つ。 */
export const useCopyToClipboard = () => {
  const [copyResult, setCopyResult] = useState<CopyResult | null>(null);

  const copy = async (text: string) => {
    // 続けて押しても、結果が出し直されて読み上げられるようにする
    setCopyResult(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopyResult('success');
    } catch {
      setCopyResult('error');
    }
  };

  return { copyResult, copy };
};

export type { CopyResult };
