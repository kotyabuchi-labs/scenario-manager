'use client';

import { LoginRequired } from '@/components/blocks/AuthPrompt';
import { useTwoPaneState } from '@/components/blocks/TwoPaneLayout';

/** 未ログインで一覧を開いたときにログインを案内する。 */
export const FeedbackBrowseLoginRequired = () => {
  const { isDetailOpen } = useTwoPaneState();

  // 詳細を開いている間は、詳細ペインがログインの案内を担当する。
  if (isDetailOpen) return null;

  return (
    <LoginRequired
      title="フィードバック"
      message="フィードバックを見るにはログインが必要です"
    />
  );
};
