'use client';

import { useEffect, useId, useState, useTransition } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  MagnifyingGlass,
  SpinnerGap,
  UserPlus,
} from '@phosphor-icons/react/ssr';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { SearchFailure } from '../../../_components/SearchFailure';
import { useMemberSearch } from '../../../memberSearch/useMemberSearch';
import { addParticipantAction } from '../../actions';
import {
  ADD_PARTICIPANT_FAILED_MESSAGE,
  ADD_PARTICIPANT_USER_REQUIRED_MESSAGE,
} from '../../messages';
import { type AddParticipantValues, addParticipantSchema } from '../../schema';
import { parseAddParticipantDraft } from '../../sessionFormDrafts';
import { visuallyHidden } from '../../styles';
import { getParticipantTypeOptions } from '../participantTypeOptions';
import * as styles from '../styles';
import { MemberCandidates } from './MemberCandidates';
import { MEMBERS_UNKNOWN_OUTCOME } from './unknownOutcome';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Input } from '@/components/elements/input';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { RadioGroup } from '@/components/elements/radio-group';
import { ParticipantStatuses, ParticipantTypes } from '@/db/enum';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { isLoginExpired } from '@/lib/saveFailureMessage';
import { underlineLabel } from '@/styles/interaction';

import type { SessionParticipantView } from '../../../interface';
import type { UserSummary } from '../../../memberSearch/actions';

type AddParticipantDialogProps = {
  sessionId: string;
  participants: SessionParticipantView[];
  hasKeeper: boolean;
  /** プレイヤーの席が埋まっているか。GM と観戦者は席を使わない */
  isFull: boolean;
};

const NOT_SELECTED: string = '';

/** すでに参加者の一覧にいる利用者の状態。選べるなら null */
const getStatusLabel = (
  participants: SessionParticipantView[],
  targetUserId: string,
) => {
  const status = participants.find(
    ({ userId }) => userId === targetUserId,
  )?.participantStatus;
  if (status === ParticipantStatuses.CONFIRMED.value) return '参加中';
  if (status === ParticipantStatuses.PENDING.value) return '申請中';
  return null;
};

/** 主催者が、参加していない利用者を確定した参加者として加えるダイアログと、開くボタン */
export const AddParticipantDialog = ({
  sessionId,
  participants,
  hasKeeper,
  isFull,
}: AddParticipantDialogProps) => {
  const formId = useId();
  const queryId = `${formId}-query`;
  const errorId = `${formId}-user-error`;
  const seatId = `${formId}-seat`;
  const seatFullId = `${formId}-seat-full`;
  const noteId = `${formId}-note`;
  const router = useRouter();
  const { addMessage } = useSystemMessageActions();
  const [isOpen, setIsOpen] = useState(false);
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

  const candidates = (isNil(restoredUser) ? results : [restoredUser]).map(
    (user) => ({ user, status: getStatusLabel(participants, user.user_id) }),
  );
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
      disabled: isFull && value === ParticipantTypes.PLAYER.value,
    }),
  );

  // 選ばずに追加しようとしたら、選び直せる検索欄へ移す。スマホで知らせが画面の外になるため
  const userError = errors.userId;
  useEffect(() => {
    if (!isNil(userError)) inputRef.current?.focus();
  }, [userError, inputRef]);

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
      try {
        const result = await addParticipantAction(sessionId, data);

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
      } catch {
        setServerError(MEMBERS_UNKNOWN_OUTCOME);
      }
    });
  };

  return (
    <Modal
      open={isOpen}
      onOpenChange={handleOpenChange}
      title="参加者を追加"
      size="md"
      dismissible={!isPending}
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
            aria-describedby={noteId}
          >
            追加する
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
        <div className={styles.dialog_field}>
          <label htmlFor={queryId} className={styles.dialog_label}>
            利用者を探す
          </label>
          <Input
            ref={inputRef}
            id={queryId}
            size="form"
            focusStyle="field"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            placeholder="表示名かユーザーID"
            autoComplete="off"
            prefix={<MagnifyingGlass aria-hidden="true" />}
            suffix={
              isSearching ? (
                <SpinnerGap
                  className={styles.memberSearch_spinner}
                  aria-hidden="true"
                />
              ) : null
            }
            aria-busy={isSearching}
            aria-invalid={!isNil(userError)}
            aria-describedby={isNil(userError) ? undefined : errorId}
          />
          {isNil(failureMessage) ? null : (
            <SearchFailure message={failureMessage} onRetry={retry} />
          )}
          {candidates.length > 0 ? (
            <MemberCandidates
              candidates={candidates}
              selectedUserId={selectedUser?.user_id ?? null}
              onSelect={handleSelect}
            />
          ) : null}
          <output className={styles.dialog_note}>
            {hasNoMatch ? '一致する利用者がいません' : null}
            {results.length > 0 ? (
              <span className={visuallyHidden}>
                候補が{results.length}人います
              </span>
            ) : null}
          </output>
          <FieldError id={errorId} error={userError} />
        </div>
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
                aria-describedby={isFull ? seatFullId : undefined}
                variant="card"
                orientation="horizontal"
              />
            )}
          />
          {isFull ? (
            <p id={seatFullId} className={styles.dialog_note}>
              プレイヤーの席が埋まっています。基本情報の参加上限数を増やすと追加できます
            </p>
          ) : null}
        </div>
        <p id={noteId} className={styles.dialog_note}>
          申請や承認なしで、すぐに参加が確定します。
        </p>
      </form>
    </Modal>
  );
};

export type { AddParticipantDialogProps };
