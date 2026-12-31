'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { createSessionAction } from '../actions';
import { SESSION_CREATE_FAILED_MESSAGE } from '../schema';
import { parseSessionDraft, type SessionDraft } from '../sessionDraft';
import { SessionForm } from './SessionForm';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { isLoginExpired } from '@/lib/saveFailureMessage';

import type { ComponentProps } from 'react';
import type { SessionFormValues } from '../schema';

const CREATE_OPERATION = 'session-create';
const DRAFT_NAME = 'session-create';

type SessionFormContainerProps = Pick<
  ComponentProps<typeof SessionForm>,
  | 'systems'
  | 'currentUserId'
  | 'creatorName'
  | 'defaultValues'
  | 'initialScenario'
  | 'ownTemplates'
>;

export const SessionFormContainer = (props: SessionFormContainerProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const [draft, setDraft] = useState<SessionDraft>();
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: DRAFT_NAME,
    parse: parseSessionDraft,
    onRestore: (restored) => setDraft(restored),
  });

  const handleSubmit = (
    data: SessionFormValues,
    selection: Pick<SessionDraft, 'scenario' | 'members'>,
  ) => {
    clearOperation(CREATE_OPERATION);
    startTransition(async () => {
      try {
        const result = await createSessionAction(data);
        if (!result.success && isLoginExpired(result.error)) {
          keepDraftForLogin('セッションを作成できませんでした', {
            values: data,
            ...selection,
          });
          return;
        }
        if (!result.success) {
          addMessage('danger', result.error.message, CREATE_OPERATION);
          return;
        }
        removeDraft();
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
    <SessionForm
      {...props}
      // 初期値は作るときにしか読まれないので、戻す入力があれば作り直す
      key={isNil(draft) ? 'new' : 'draft'}
      defaultValues={draft?.values ?? props.defaultValues}
      initialScenario={
        isNil(draft) ? props.initialScenario : (draft.scenario ?? undefined)
      }
      initialMembers={draft?.members}
      onSubmit={handleSubmit}
      isSubmitting={isPending}
    />
  );
};
