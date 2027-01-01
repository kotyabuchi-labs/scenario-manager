'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PencilSimple, X } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { updateCharacterSheetAction } from '../../actions';
import { type CharacterSheetValues, characterSheetSchema } from '../../schema';
import { parseCharacterSheetDraft } from '../../sessionFormDrafts';
import * as styles from '../../styles';
import { useFocusOnSaveError } from '../useFocusOnSaveError';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Input } from '@/components/elements/input/input';
import { ParticipantTypes } from '@/db/enum';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired, unconfirmedMessage } from '@/lib/saveFailureMessage';

type CharacterSheetEditProps = {
  sessionId: string;
  characterSheetUrl: string | null;
  participantType: string;
};

export const CharacterSheetEdit = ({
  sessionId,
  characterSheetUrl,
  participantType,
}: CharacterSheetEditProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [optimisticUrl, setOptimisticUrl] = useOptimistic(characterSheetUrl);
  const [serverError, setServerError] = useState<string | null>(null);
  const saveButtonRef = useFocusOnSaveError(isPending, serverError);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<CharacterSheetValues>({
    resolver: zodResolver(characterSheetSchema),
    defaultValues: {
      url: characterSheetUrl ?? '',
    },
  });

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `session-character-sheet:${sessionId}`,
    parse: parseCharacterSheetDraft,
    onRestore: (draft) => {
      reset(draft, { keepDefaultValues: true });
      setIsEditing(true);
    },
  });

  const onSubmit = (data: CharacterSheetValues) => {
    setServerError(null);
    const normalizedUrl = data.url === '' ? null : data.url;

    startTransition(async () => {
      setOptimisticUrl(normalizedUrl);
      const result = await confirmRepeatableSave(() =>
        updateCharacterSheetAction(sessionId, data.url),
      );
      if (isNil(result)) {
        markSessionListsDirty();
        setServerError(unconfirmedMessage('キャラシを保存できた'));
        return;
      }
      if (result.success) markSessionListsDirty();
      if (!result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(
          'キャラシを保存できませんでした',
          data,
          saveButtonRef,
        );
      } else if (!result.success) {
        setServerError(result.error.message);
      } else {
        removeDraft();
        setIsEditing(false);
        reset({ url: normalizedUrl ?? '' });
      }
    });
  };

  const handleCancel = () => {
    setIsEditing(false);
    setServerError(null);
    reset({ url: characterSheetUrl ?? '' });
  };

  // 保存中は入力欄を閉じ、変えた値の表示に替える（入力はフォームの状態に残る）
  if (isEditing && !isPending) {
    return (
      <form
        onSubmit={handleSubmit(onSubmit)}
        className={styles.participants_csEditForm}
      >
        <div className={styles.participants_csEditInputRow}>
          <Input
            type="url"
            aria-label="キャラクターシートURL"
            placeholder="https://..."
            size="xs"
            {...register('url')}
          />
        </div>
        <FieldError error={errors.url} />
        {!isNil(serverError) && (
          <p role="alert" className={styles.participants_csEditError}>
            {serverError}
          </p>
        )}
        <div className={styles.participants_csEditActions}>
          <Button
            type="button"
            variant="ghost"
            status="secondary"
            size="md"
            onClick={handleCancel}
            prefix={<X size={14} />}
          >
            キャンセル
          </Button>
          <Button ref={saveButtonRef} type="submit" variant="solid" size="md">
            保存
          </Button>
        </div>
      </form>
    );
  }

  const isPlayer = participantType === ParticipantTypes.PLAYER.value;
  const hasUrl = !isNil(optimisticUrl);

  return (
    <div className={styles.participants_csEditWrap}>
      {isPlayer && hasUrl ? (
        <a
          href={optimisticUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.participants_csLink}
        >
          キャラシあり
        </a>
      ) : (
        <span
          className={styles.participants_sheetStatus({ missing: isPlayer })}
        >
          {isPlayer ? 'キャラシ未提出' : 'キャラシ不要'}
        </span>
      )}
      {hasUrl ? (
        <IconButton
          type="button"
          variant="ghost"
          status="secondary"
          size="xs"
          aria-label="キャラクターシートURLを編集"
          className={styles.participants_csEditButton}
          disabled={isPending}
          onClick={() => setIsEditing(true)}
        >
          <PencilSimple size={14} />
        </IconButton>
      ) : (
        <Button
          type="button"
          size="xs"
          variant="subtle"
          status="secondary"
          className={styles.participants_csEditButton}
          disabled={isPending}
          onClick={() => setIsEditing(true)}
        >
          登録
        </Button>
      )}
    </div>
  );
};

export type { CharacterSheetEditProps };
