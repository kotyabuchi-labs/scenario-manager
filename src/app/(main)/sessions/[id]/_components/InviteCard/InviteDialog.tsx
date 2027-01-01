'use client';

import { useId, useMemo, useRef, useState, useTransition } from 'react';
import { type FieldError, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import { SearchFailure } from '../../../_components/SearchFailure';
import { useMemberSearch } from '../../../memberSearch/useMemberSearch';
import { inviteToSessionAction } from '../../invite/actions';
import { INVITE_FAILED_MESSAGE } from '../../invite/messages';
import { type InviteFormValues, inviteFormSchema } from '../../invite/schema';
import { getMemberStatusLabel, MemberSearchField } from '../MemberPicker';
import * as styles from '../styles';
import { InviteCandidates } from './InviteCandidates';
import { useInviteCandidates } from './useInviteCandidates';

import { Button } from '@/components/elements/button/button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';

import type { SessionParticipantView } from '../../../interface';
import type { UserSummary } from '../../../memberSearch/actions';

type InviteDialogProps = {
  sessionId: string;
  participants: SessionParticipantView[];
  /** 主催者。参加者の一覧にいなくても選べない */
  organizerIds: string[];
};

const defaultValues: InviteFormValues = { users: [] };

const parseInviteDraft = (value: unknown) =>
  inviteFormSchema.safeParse(value).data;

/** 主催者が、選んだ利用者に募集への招待を送るダイアログと、開くボタン */
export const InviteDialog = ({
  sessionId,
  participants,
  organizerIds,
}: InviteDialogProps) => {
  const formId = useId();
  const { addMessage } = useSystemMessageActions();
  const [isOpen, setIsOpen] = useState(false);
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    inputRef,
    query,
    results,
    hasNoMatch,
    failureMessage,
    isPending: isSearching,
    changeQuery,
    clear,
    retry,
  } = useMemberSearch();
  const {
    following,
    invitedUserIds,
    failureMessage: loadFailureMessage,
    isLoading,
    load,
  } = useInviteCandidates(sessionId);
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues,
  });
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-invite:${sessionId}`,
    parse: parseInviteDraft,
    onRestore: (values) => {
      reset(values);
      load();
      setIsOpen(true);
    },
  });

  const getStatus = (userId: string) => {
    const status = getMemberStatusLabel(participants, userId);
    if (!isNil(status)) return status;
    if (organizerIds.includes(userId)) return '主催者';
    if (invitedUserIds.includes(userId)) return '招待済み';
    return null;
  };
  const toCandidate = (user: UserSummary) => ({
    user,
    status: getStatus(user.user_id),
  });

  const users = useWatch({ control, name: 'users' });
  // 選んだあとに招待済みなどと分かった人は、選んでいない扱いにする
  const selectedUsers = users.filter(({ user_id }) =>
    isNil(getStatus(user_id)),
  );
  const selectedUserIds = selectedUsers.map(({ user_id }) => user_id);
  const selectedListRef = useRef<HTMLDivElement>(null);
  // 検索の結果が出るまでは、フォロー中の人を並べたままにする
  const listedUsers = results ?? following;
  // 検索し直して一覧から消えても、選んだ人を確かめて外せるようにする
  const unlistedUsers = selectedUsers.filter(
    ({ user_id }) => !listedUsers.some((listed) => listed.user_id === user_id),
  );
  // 配列の項目なので、全体の誤りの型に絞る。検索欄へ移す合図にもなるので、描き直しでは作り直さない
  const usersError = useMemo<FieldError | undefined>(
    () =>
      isNil(errors.users?.message)
        ? undefined
        : { type: 'validate', message: errors.users.message },
    [errors.users],
  );

  const handleOpenChange = ({ open }: { open: boolean }) => {
    if (open) {
      reset(defaultValues);
      clear();
      setServerError(null);
      load();
    }
    setIsOpen(open);
  };

  const handleToggle = (user: UserSummary) => {
    setValue(
      'users',
      selectedUserIds.includes(user.user_id)
        ? selectedUsers.filter(({ user_id }) => user_id !== user.user_id)
        : [...selectedUsers, user],
    );
    clearErrors('users');
  };

  // ref を instanceof で絞るのは、台帳の抽出器が focus の呼び出し先を追えるようにするため
  /** 「選択中」から外すと行ごと消えるので、隣の人か、いなければ検索欄へフォーカスを移す */
  const handleRemove = (user: UserSummary) => {
    const list = selectedListRef.current;
    const rows =
      list instanceof HTMLElement ? list.querySelectorAll('input') : [];
    const index = unlistedUsers.indexOf(user);
    const next = rows[index + 1] ?? rows[index - 1] ?? inputRef.current;
    if (next instanceof HTMLElement) next.focus();
    handleToggle(user);
  };

  const handleReload = () => {
    load();
    // 押した「再試行」は読み込みの間に消えるので、続けて探せる検索欄へ移す
    const input = inputRef.current;
    if (input instanceof HTMLElement) input.focus();
  };

  const onSubmit = ({ users: invitees }: InviteFormValues) => {
    if (isPending) return;
    setServerError(null);

    startTransition(async () => {
      const userIds = invitees.map(({ user_id }) => user_id);
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(userIds),
        (isResend) => inviteToSessionAction(sessionId, { userIds }, isResend),
      );
      if (isNil(result)) {
        setServerError(unconfirmedMessage('招待を送れた'));
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(INVITE_FAILED_MESSAGE, { users: invitees });
        return;
      }
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }

      removeDraft();
      setIsOpen(false);
      addMessage('success', `${result.data}人に招待を送りました`);
    });
  };

  return (
    <Modal
      open={isOpen}
      onOpenChange={handleOpenChange}
      title="招待を送る"
      size="md"
      dismissible={!isPending}
      alert={serverError}
      trigger={<Button type="button">招待を送る</Button>}
      footer={
        <>
          <ModalDismissButton
            onClick={() => setIsOpen(false)}
            disabled={isPending}
          >
            キャンセル
          </ModalDismissButton>
          <Button
            type="submit"
            size="md"
            loading={isPending}
            loadingText="送っています..."
            form={formId}
          >
            {selectedUsers.length > 0
              ? `${selectedUsers.length}人に送る`
              : '送る'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          setValue('users', selectedUsers);
          return handleSubmit(onSubmit)(event);
        }}
        className={styles.dialog_form}
        noValidate
      >
        <MemberSearchField
          inputRef={inputRef}
          query={query}
          isSearching={isSearching || isLoading}
          hasNoMatch={hasNoMatch}
          matchCount={listedUsers.length}
          failureMessage={failureMessage}
          error={usersError}
          onQueryChange={changeQuery}
          onRetry={retry}
        >
          {isNil(loadFailureMessage) ? null : (
            <SearchFailure
              message={loadFailureMessage}
              onRetry={handleReload}
            />
          )}
          {unlistedUsers.length > 0 ? (
            <InviteCandidates
              ref={selectedListRef}
              label="選択中"
              candidates={unlistedUsers.map(toCandidate)}
              selectedUserIds={selectedUserIds}
              onToggle={handleRemove}
            />
          ) : null}
          {listedUsers.length > 0 ? (
            <InviteCandidates
              label={isNil(results) ? 'フォロー中' : '検索結果'}
              candidates={listedUsers.map(toCandidate)}
              selectedUserIds={selectedUserIds}
              onToggle={handleToggle}
            />
          ) : null}
        </MemberSearchField>
      </form>
    </Modal>
  );
};

export type { InviteDialogProps };
