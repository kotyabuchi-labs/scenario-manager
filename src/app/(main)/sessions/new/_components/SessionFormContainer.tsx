'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { createSessionAction } from '../actions';
import { SessionForm } from './SessionForm';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { ComponentProps } from 'react';
import type { SessionFormValues } from '../schema';

type SessionFormContainerProps = Pick<
  ComponentProps<typeof SessionForm>,
  | 'systems'
  | 'currentUserId'
  | 'creatorName'
  | 'defaultValues'
  | 'initialScenario'
>;

export const SessionFormContainer = (props: SessionFormContainerProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { addMessage } = useSystemMessageActions();

  const handleSubmit = (data: SessionFormValues) => {
    startTransition(async () => {
      const result = await createSessionAction(data);

      if (result.success) markSessionListsDirty();
      if (!result.success) {
        addMessage(
          'danger',
          result.error?.message ?? 'セッションを作成できませんでした',
        );
      } else {
        addMessage('success', 'セッションを作成しました');
        router.push(`/sessions/${result.data.gameSessionId}`);
      }
    });
  };

  return (
    <SessionForm {...props} onSubmit={handleSubmit} isSubmitting={isPending} />
  );
};
