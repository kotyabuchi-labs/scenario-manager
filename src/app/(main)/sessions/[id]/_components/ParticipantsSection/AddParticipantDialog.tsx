'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { useMemberSearch } from '../../../memberSearch/useMemberSearch';
import { addParticipantAction } from '../../actions';
import {
  ADD_PARTICIPANT_FAILED_MESSAGE,
  ADD_PARTICIPANT_USER_REQUIRED_MESSAGE,
} from '../../messages';
import { type AddParticipantValues, addParticipantSchema } from '../../schema';
import { parseAddParticipantDraft } from '../../sessionFormDrafts';
import { getMemberStatusLabel, MemberSearchField } from '../MemberPicker';
import { getParticipantTypeOptions } from '../participantTypeOptions';
import * as styles from '../styles';
import { MemberCandidates } from './MemberCandidates';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Button } from '@/components/elements/button/button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { RadioGroup } from '@/components/elements/radio-group';
import { ParticipantTypes } from '@/db/enum';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';
import { underlineLabel } from '@/styles/interaction';

import type { SessionParticipantView } from '../../../interface';
import type { UserSummary } from '../../../memberSearch/actions';

type AddParticipantDialogProps = {
  sessionId: string;
  participants: SessionParticipantView[];
  hasKeeper: boolean;
  /** プレイヤーの席が埋まっているときに出す札。GM と観戦者は席を使わない */
  fullSeatLabel: string | null;
  onEditCapacity: () => void;
};

const NOT_SELECTED: string = '';

/** 主催者が、参加していない利用者を確定した参加者として加えるダイアログと、開くボタン */
export const AddParticipantDialog = ({
  sessionId,
  participants,
  hasKeeper,
  fullSeatLabel,
  onEditCapacity,
}: AddParticipantDialogProps) => {
  const formId = useId();
  const isFull = !isNil(fullSeatLabel);
  const seatId = `${formId}-seat`;
  const router = useRouter();
  const { addMessage } = useSystemMessageActions();
  const [isOpen, setIsOpen] = useState(false);
  // 閉じ終わってから編集を開く（閉じるときのフォーカスの戻りに負けないように）
  const [opensCapacity, setOpensCapacity] = useState(false);
  const unconfirmedKey = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  // ログインし直して戻した利用者。検索し直さなくても候補に出す
  const [restoredUser, setRestoredUser] = useState<UserSummary | null>(null);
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

  const defaultValues: AddParticipantValues = {
    userId: NOT_SELECTED,
    participantType: isFull
      ? ParticipantTypes.SPECTATOR.value
      : ParticipantTypes.PLAYER.value,
  };
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<AddParticipantValues>({
    resolver: zodResolver(addParticipantSchema),
    defaultValues,
  });
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-add-participant:${sessionId}`,
    parse: parseAddParticipantDraft,
    onRestore: ({ user, ...values }) => {
      reset(values);
      setRestoredUser(user);
      setIsOpen(true);
    },
  });

  const candidates = (
    isNil(restoredUser) ? (results ?? []) : [restoredUser]
  ).map((user) => ({
    user,
    status: getMemberStatusLabel(participants, user.user_id),
  }));
  const userId = useWatch({ control, name: 'userId' });
  // 検索の結果が入れ替わって候補から消えた人は、選んでいない扱いにする
  const selectedUser =
    candidates.find(
      ({ user, status }) => user.user_id === userId && isNil(status),
    )?.user ?? null;
  const seatItems = getParticipantTypeOptions(hasKeeper).map(
    ({ label, value }) => ({
      label,
      value,
      ...(!isNil(fullSeatLabel) && value === ParticipantTypes.PLAYER.value
        ? { disabled: true, description: fullSeatLabel }
        : {}),
    }),
  );

  const handleOpenChange = ({ open }: { open: boolean }) => {
    if (open) {
      reset(defaultValues);
      clear();
      setRestoredUser(null);
      setServerError(null);
    }
    setIsOpen(open);
  };

  const handleQueryChange = (value: string) => {
    setValue('userId', NOT_SELECTED);
    clearErrors('userId');
    setRestoredUser(null);
    changeQuery(value);
  };

  const handleSelect = (selectedUserId: string) => {
    setValue('userId', selectedUserId);
    clearErrors('userId');
  };

  const onSubmit = (data: AddParticipantValues) => {
    if (isPending) return;
    if (isNil(selectedUser)) {
      setError('userId', { message: ADD_PARTICIPANT_USER_REQUIRED_MESSAGE });
      return;
    }
    setServerError(null);

    startTransition(async () => {
      const result = await confirmSave(
        unconfirmedKey,
        JSON.stringify(data),
        (isResend) => addParticipantAction(sessionId, data, isResend),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('参加者を追加できた'));
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(ADD_PARTICIPANT_FAILED_MESSAGE, {
          ...data,
          user: selectedUser,
        });
        return;
      }
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }

      removeDraft();
      markSessionListsDirty();
      setIsOpen(false);
      addMessage(
        'success',
        `${selectedUser.nickname}さんを参加者に追加しました`,
      );
      router.refresh();
    });
  };

  return (
    <Modal
      open={isOpen}
      onOpenChange={handleOpenChange}
      title="参加者を追加"
      size="md"
      dismissible={!isPending}
      onExitComplete={() => {
        if (!opensCapacity) return;
        setOpensCapacity(false);
        onEditCapacity();
      }}
      alert={serverError}
      trigger={
        <Button
          type="button"
          variant="subtle"
          status="secondary"
          size="xs"
          className="group"
        >
          <UserPlus size={16} aria-hidden="true" />
          <span className={underlineLabel}>参加者を追加</span>
        </Button>
      }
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
            loadingText="追加しています..."
            form={formId}
          >
            参加を確定
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={handleSubmit(onSubmit)}
        className={styles.dialog_form}
        noValidate
      >
        <MemberSearchField
          inputRef={inputRef}
          query={query}
          isSearching={isSearching}
          hasNoMatch={hasNoMatch}
          matchCount={candidates.length}
          failureMessage={failureMessage}
          error={errors.userId}
          onQueryChange={handleQueryChange}
          onRetry={retry}
        >
          {candidates.length > 0 ? (
            <MemberCandidates
              candidates={candidates}
              selectedUserId={selectedUser?.user_id ?? null}
              onSelect={handleSelect}
            />
          ) : null}
        </MemberSearchField>
        <div className={styles.dialog_field}>
          <span id={seatId} className={styles.dialog_label}>
            参加の枠
          </span>
          <Controller
            name="participantType"
            control={control}
            render={({ field }) => (
              <RadioGroup
                items={seatItems}
                name={field.name}
                value={field.value}
                onValueChange={({ value }) => field.onChange(value)}
                aria-labelledby={seatId}
                variant="card"
                orientation="horizontal"
              />
            )}
          />
          {isFull ? (
            <Button
              type="button"
              variant="subtle"
              status="secondary"
              size="sm"
              className={styles.dialog_inlineAction}
              onClick={() => {
                setOpensCapacity(true);
                setIsOpen(false);
              }}
            >
              参加上限を変更
            </Button>
          ) : null}
        </div>
      </form>
    </Modal>
  );
};

export type { AddParticipantDialogProps };
