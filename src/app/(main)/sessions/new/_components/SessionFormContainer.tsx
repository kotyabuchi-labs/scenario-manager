'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { equals, isNil } from 'ramda';
import { ulid } from 'ulid';

import { createSessionAction } from '../actions';
import {
  SESSION_CREATE_FAILED_MESSAGE,
  SESSION_CREATE_UNKNOWN_MESSAGE,
} from '../schema';
import { parseSessionDraft, type SessionDraft } from '../sessionDraft';
import { SessionForm } from './SessionForm';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';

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

  /** 前に送ったセッション。作成できていることもあるので、同じ入力なら同じ ID で送る */
  const lastSent = useRef<{ id: string; data: SessionFormValues } | null>(null);

  const handleSubmit = (
    data: SessionFormValues,
    selection: Pick<SessionDraft, 'scenario' | 'members'>,
  ) => {
    clearOperation(CREATE_OPERATION);
    startTransition(async () => {
      const firstId = equals(lastSent.current?.data, data)
        ? lastSent.current?.id
        : undefined;
      const { id, result } = await sendNewRow(firstId ?? ulid(), (newId) =>
        confirmRepeatableSave(() => createSessionAction(newId, data)),
      );
      lastSent.current = { id, data };
      if (isNil(result)) {
        // 作成は済んでいることもあるので、一覧は取り直す
        markSessionListsDirty();
        addMessage('danger', SESSION_CREATE_UNKNOWN_MESSAGE, CREATE_OPERATION);
        return;
      }
      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(SESSION_CREATE_FAILED_MESSAGE, {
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
      router.push(`/sessions/${id}`);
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
