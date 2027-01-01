'use client';

import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import { type ShareInput, shareInputSchema } from '../schema';
import { SharedTemplateContent } from './SharedTemplateContent';
import * as styles from './styles';
import { useImportTemplate } from './useImportTemplate';

import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { MAX_TEMPLATES_PER_USER } from '@/lib/channelTemplates/schema';

import type { OpenedShareLink } from '../interface';

type ImportTemplateDialogProps = {
  open: boolean;
  onOpenChange: (details: { open: boolean }) => void;
  /** 開いた共有リンク。あれば、入力を飛ばして内容から始める */
  shareLink: OpenedShareLink | null;
  /** テンプレートが上限に達していて、追加できないか */
  isLimitReached: boolean;
  /** ログインが切れていて、案内を出すために閉じるとき */
  onLoginExpired: () => void;
  onImported: (templateId: string) => void;
};

/** 共有リンクか ID からテンプレートの内容を見て、自分のテンプレートに追加する。 */
export const ImportTemplateDialog = ({
  open,
  onOpenChange,
  shareLink,
  isLimitReached,
  onLoginExpired,
  onImported,
}: ImportTemplateDialogProps) => {
  const id = useId();
  const {
    register,
    handleSubmit,
    reset: resetForm,
    formState: { errors },
  } = useForm<ShareInput>({
    resolver: zodResolver(shareInputSchema),
    defaultValues: { input: shareLink?.input ?? '' },
  });
  const {
    template,
    inputError,
    error,
    isPending,
    clearFailure,
    open: openTemplate,
    add,
    reset,
  } = useImportTemplate({
    shareLink,
    onLoginExpired: () => onLoginExpired(),
    onReset: () => resetForm({ input: '' }),
    onImported: (templateId) => onImported(templateId),
  });
  const isContentShown = !isNil(template);
  const isBlockedByLimit = isContentShown && isLimitReached;
  const fieldError = errors.input?.message ?? inputError;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={reset}
      title="テンプレートを取り込む"
      alert={error}
      dismissible={!isPending}
      footer={
        <>
          {/* 中身だけを出し入れする。枠ごと足すと読み上げられないことがある */}
          <output className={styles.import_limit}>
            {isBlockedByLimit ? (
              <Badge size="sm" variant="neutral">
                自分のテンプレート {MAX_TEMPLATES_PER_USER} /{' '}
                {MAX_TEMPLATES_PER_USER}件
              </Badge>
            ) : null}
          </output>
          <ModalDismissButton
            disabled={isPending}
            onClick={() => onOpenChange({ open: false })}
          >
            {isBlockedByLimit ? '閉じる' : 'キャンセル'}
          </ModalDismissButton>
          {isContentShown ? null : (
            <Button
              type="submit"
              form={`${id}-form`}
              loading={isPending}
              loadingText="読み込み中..."
            >
              内容を見る
            </Button>
          )}
          {isContentShown && !isBlockedByLimit ? (
            <Button
              type="button"
              loading={isPending}
              loadingText="追加中..."
              onClick={() => add()}
            >
              自分のテンプレートに追加
            </Button>
          ) : null}
        </>
      }
    >
      {isContentShown ? (
        <SharedTemplateContent template={template} />
      ) : (
        <form
          id={`${id}-form`}
          noValidate
          onSubmit={handleSubmit((values) => openTemplate(values))}
        >
          <FormField
            id={`${id}-input`}
            label="リンクか ID"
            error={isNil(fieldError) ? undefined : { message: fieldError }}
            errorId={`${id}-error`}
          >
            <Input
              id={`${id}-input`}
              placeholder="例: K7M2-QX9R-4TBN"
              autoComplete="off"
              aria-invalid={!isNil(fieldError)}
              aria-describedby={isNil(fieldError) ? undefined : `${id}-error`}
              {...register('input', { onChange: () => clearFailure() })}
            />
          </FormField>
        </form>
      )}
    </Modal>
  );
};

export type { ImportTemplateDialogProps };
