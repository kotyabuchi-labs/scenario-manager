'use client';

import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import { TEMPLATE_LIMIT_REACHED_MESSAGE } from '../messages';
import { type ShareInput, shareInputSchema } from '../schema';
import { SharedTemplateContent } from './SharedTemplateContent';
import { useImportTemplate } from './useImportTemplate';

import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Modal, ModalDismissButton } from '@/components/elements/modal';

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

/** ID か共有リンクからテンプレートの内容を見て、自分のテンプレートに追加する。 */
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
    error,
    isPending,
    clearError,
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
  const isAddable = isContentShown && !isLimitReached;
  const limitMessage = isLimitReached ? TEMPLATE_LIMIT_REACHED_MESSAGE : null;
  const fieldError = errors.input?.message ?? error;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      onExitComplete={reset}
      title="テンプレートを取り込む"
      alert={isContentShown ? (error ?? limitMessage) : null}
      dismissible={!isPending}
      footer={
        <>
          <ModalDismissButton
            disabled={isPending}
            onClick={() => onOpenChange({ open: false })}
          >
            {isContentShown && isLimitReached ? '閉じる' : 'キャンセル'}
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
          {isAddable ? (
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
            label="ID か共有リンク"
            error={isNil(fieldError) ? undefined : { message: fieldError }}
            errorId={`${id}-error`}
          >
            <Input
              id={`${id}-input`}
              placeholder="例: K7M2-QX9R-4TBN"
              autoComplete="off"
              aria-invalid={!isNil(fieldError)}
              aria-describedby={isNil(fieldError) ? undefined : `${id}-error`}
              {...register('input', { onChange: () => clearError() })}
            />
          </FormField>
        </form>
      )}
    </Modal>
  );
};

export type { ImportTemplateDialogProps };
