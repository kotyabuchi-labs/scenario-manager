'use client';

import { useEffect, useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import { type SessionLinkValues, sessionLinkSchema } from '../../schema';
import * as dialogStyles from '../styles';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { Input } from '@/components/elements/input/input';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { Select } from '@/components/elements/select/select';
import { SessionLinkTypes } from '@/db/enum';

import type { SessionLink } from '../../../interface';

/** Select の選択肢 */
const linkTypeItems = Object.values(SessionLinkTypes).map((item) => ({
  label: item.label,
  value: item.value,
}));

type LinkFormDialogProps = {
  /** ダイアログの開閉状態 */
  open: boolean;
  /** ダイアログの開閉変更 */
  onOpenChange: (details: { open: boolean }) => void;
  /** 編集対象のリンク（新規追加時は undefined） */
  editingLink?: SessionLink | undefined;
  /** ログインし直したあとに戻す入力。あれば、リンクの今の値の代わりに入れる */
  draft?: SessionLinkValues | undefined;
  /** フォームデータの送信（親で Action を実行する） */
  onSubmit: (data: SessionLinkValues) => void;
  /** 送信中の状態 */
  isPending: boolean;
  /** サーバー側のエラーメッセージ */
  serverError: string | null;
};

export const LinkFormDialog = ({
  open,
  onOpenChange,
  editingLink,
  draft,
  onSubmit,
  isPending,
  serverError,
}: LinkFormDialogProps) => {
  const formId = useId();
  const linkTypeId = `${formId}-type`;
  const urlId = `${formId}-url`;
  const labelId = `${formId}-label`;
  const isEditing = !isNil(editingLink);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<SessionLinkValues>({
    resolver: zodResolver(sessionLinkSchema),
    defaultValues: {
      linkType: 'DISCORD',
      url: '',
      label: '',
    },
  });

  /** open / editingLink 変更時にフォームをリセット */
  useEffect(() => {
    if (open) {
      if (!isNil(draft)) {
        reset({ ...draft, label: draft.label ?? '' });
      } else if (isEditing) {
        reset({
          linkId: editingLink.linkId,
          linkType: editingLink.linkType,
          url: editingLink.url,
          label: editingLink.label ?? '',
        });
      } else {
        reset({
          linkType: 'DISCORD',
          url: '',
          label: '',
        });
      }
    }
  }, [open, editingLink, isEditing, draft, reset]);

  const handleClose = () => {
    onOpenChange({ open: false });
  };

  const handleFormSubmit = (data: SessionLinkValues) => {
    if (!isPending) onSubmit(data);
  };

  const footer = (
    <>
      <ModalDismissButton onClick={handleClose} disabled={isPending}>
        キャンセル
      </ModalDismissButton>
      <Button
        type="submit"
        status="primary"
        size="md"
        disabled={isPending}
        loading={isPending}
        loadingText="保存中..."
        form={formId}
      >
        {isEditing ? '更新' : '追加'}
      </Button>
    </>
  );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'リンクを編集' : 'リンクを追加'}
      size="md"
      alert={serverError}
      footer={footer}
    >
      <form
        id={formId}
        onSubmit={handleSubmit(handleFormSubmit)}
        className={dialogStyles.dialog_form}
        noValidate
      >
        <div className={styles.linkForm_field}>
          <label htmlFor={linkTypeId} className={styles.linkForm_label}>
            リンクタイプ
            <span className={dialogStyles.dialog_requiredBadge} aria-hidden>
              必須
            </span>
          </label>
          <Controller
            name="linkType"
            control={control}
            render={({ field }) => (
              <Select
                items={linkTypeItems}
                ids={{ trigger: linkTypeId }}
                value={[field.value]}
                onValueChange={(details) => {
                  const selected = details.value[0];
                  if (selected) {
                    field.onChange(selected);
                  }
                }}
                placeholder="リンクタイプを選択"
                aria-label="リンクタイプ"
                required
              />
            )}
          />
          <FieldError error={errors.linkType} />
        </div>

        <div className={styles.linkForm_field}>
          <label htmlFor={urlId} className={styles.linkForm_label}>
            URL
            <span className={dialogStyles.dialog_requiredBadge} aria-hidden>
              必須
            </span>
          </label>
          <Input
            id={urlId}
            type="url"
            placeholder="https://..."
            required
            {...register('url')}
          />
          <FieldError error={errors.url} />
        </div>

        <div className={styles.linkForm_field}>
          <label htmlFor={labelId} className={styles.linkForm_label}>
            ラベル
            <span className={styles.linkForm_optionalBadge}>任意</span>
          </label>
          <Input
            id={labelId}
            placeholder="表示名（省略時はリンクタイプ名）"
            {...register('label')}
          />
          <FieldError error={errors.label} />
        </div>
      </form>
    </Modal>
  );
};

export type { LinkFormDialogProps };
