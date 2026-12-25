'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { createSessionAction } from '../actions';
import { SESSION_CREATE_FAILED_MESSAGE } from '../schema';
import { SessionForm } from './SessionForm';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { ComponentProps } from 'react';
import type { SessionFormValues } from '../schema';

const CREATE_OPERATION = 'session-create';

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
  const { addMessage, clearOperation } = useSystemMessageActions();

  const handleSubmit = (data: SessionFormValues) => {
    clearOperation(CREATE_OPERATION);
    startTransition(async () => {
      try {
        const result = await createSessionAction(data);
        if (!result.success) {
          addMessage('danger', result.error.message, CREATE_OPERATION);
          return;
        }
        markSessionListsDirty();
        addMessage('success', 'セッションを作成しました', CREATE_OPERATION);
        router.push(`/sessions/${result.data.gameSessionId}`);
      } catch {
        // 応答だけが届かず、作成は済んでいることもあるので、一覧は取り直す
        markSessionListsDirty();
        addMessage('danger', SESSION_CREATE_FAILED_MESSAGE, CREATE_OPERATION);
      }
    });
  };

  return (
    <SessionForm {...props} onSubmit={handleSubmit} isSubmitting={isPending} />
  );
};
