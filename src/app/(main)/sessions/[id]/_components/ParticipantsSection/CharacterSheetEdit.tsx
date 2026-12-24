'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PencilSimple, X } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { updateCharacterSheetAction } from '../../actions';
import { type CharacterSheetValues, characterSheetSchema } from '../../schema';
import * as styles from '../../styles';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Input } from '@/components/elements/input/input';
import { ParticipantTypes } from '@/db/enum';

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

  const onSubmit = (data: CharacterSheetValues) => {
    setServerError(null);
    const normalizedUrl = data.url === '' ? null : data.url;

    startTransition(async () => {
      setOptimisticUrl(normalizedUrl);
      try {
        const result = await updateCharacterSheetAction(sessionId, data.url);
        if (result.success) markSessionListsDirty();
        if (!result.success) {
          setServerError(
            result.error?.message ?? 'キャラシの URL を保存できませんでした',
          );
        } else {
          setIsEditing(false);
          reset({ url: normalizedUrl ?? '' });
        }
      } catch {
        setServerError('キャラシの URL を保存できませんでした');
      }
    });
  };

  const handleCancel = () => {
    setIsEditing(false);
    setServerError(null);
    reset({ url: characterSheetUrl ?? '' });
  };

  // 編集モード
  if (isEditing) {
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
          <p className={styles.participants_csEditError}>{serverError}</p>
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
          <Button
            type="submit"
            variant="solid"
            size="md"
            loading={isPending}
            loadingText="保存中..."
          >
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
          onClick={() => setIsEditing(true)}
        >
          登録
        </Button>
      )}
    </div>
  );
};

export type { CharacterSheetEditProps };
