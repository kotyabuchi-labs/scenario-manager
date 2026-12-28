'use client';

import { useEffect, useState } from 'react';
import { isNil } from 'ramda';

import { useAuthPrompt } from './authPromptContext';
import { createLoginExpiredRequest } from './createLoginExpiredRequest';

/**
 * 保存している間にログインが切れたときの、ログインの案内。できなかったことの文を渡すと開く。
 * 入力を残さない操作で使う（残すフォームは useFormDraft）
 */
export const useLoginExpiredPrompt = () => {
  const openAuthPrompt = useAuthPrompt();
  const [failure, setFailure] = useState<{ summary: string } | null>(null);

  // 案内の開き方は Context から受け取り、UI操作の抽出が追えないので、押した処理の中では状態だけを変える
  useEffect(() => {
    if (isNil(failure)) return;
    openAuthPrompt(
      createLoginExpiredRequest(failure.summary, { isInputKept: false }),
    );
    setFailure(null);
  }, [failure, openAuthPrompt]);

  const showLoginExpired = (summary: string) => setFailure({ summary });

  return { showLoginExpired };
};
