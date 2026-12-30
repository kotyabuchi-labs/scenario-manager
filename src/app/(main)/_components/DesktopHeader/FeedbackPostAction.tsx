'use client';

import { useEffect } from 'react';
import { Plus } from '@phosphor-icons/react/ssr';
import { useQueryClient } from '@tanstack/react-query';
import { useAtomValue, useSetAtom } from 'jotai';

import { feedbackListKey } from '@/app/(main)/feedback/feedbackQueries';
import { FeedbackModal } from '@/components/blocks/FeedbackModal';
import { Button } from '@/components/elements/button/button';
import {
  isFeedbackPostOpenAtom,
  setFeedbackPostOpenAtom,
} from '@/store/feedbackPost';

/** ヘッダーの「フィードバックを送る」。送ったら一覧を取り直す。 */
export const FeedbackPostAction = () => {
  const isOpen = useAtomValue(isFeedbackPostOpenAtom);
  const setIsOpen = useSetAtom(setFeedbackPostOpenAtom);
  const queryClient = useQueryClient();
  useEffect(() => () => setIsOpen(false), [setIsOpen]);

  return (
    <FeedbackModal
      open={isOpen}
      onOpenChange={({ open }) => setIsOpen(open)}
      onSuccess={() => {
        void queryClient.invalidateQueries({ queryKey: feedbackListKey });
      }}
      trigger={
        <Button type="button" size="md" status="primary">
          <Plus size={16} aria-hidden="true" />
          フィードバックを送る
        </Button>
      }
    />
  );
};
