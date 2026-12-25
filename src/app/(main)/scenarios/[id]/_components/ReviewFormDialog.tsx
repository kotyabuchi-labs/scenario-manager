'use client';

import { type RefObject, useId } from 'react';

import { ReviewForm } from '@/components/blocks/ReviewEditor';
import { Button } from '@/components/elements/button/button';
import { Modal, ModalDismissButton } from '@/components/elements/modal';

import type { ReviewFormValues } from '../schema';

type ReviewFormDialogProps = {
  open: boolean;
  onClose: () => void;
  scenarioName: string;
  isEditing: boolean;
  /** 開いたときに入れておく内容 */
  initialValues: ReviewFormValues;
  onSubmit: (values: ReviewFormValues) => void;
  /** 保存できなかった理由 */
  error: string | null;
  /** 送信のボタン。ログインの案内を閉じたあとのフォーカスの戻り先に使う */
  submitRef: RefObject<HTMLButtonElement | null>;
  /** 閉じ終わったとき */
  onExitComplete: () => void;
};

/** レビューを書く・編集するフォームのダイアログ。閉じるとフォームが外れ、開き直すと initialValues に戻る。 */
export const ReviewFormDialog = ({
  open,
  onClose,
  scenarioName,
  isEditing,
  initialValues,
  onSubmit,
  error,
  submitRef,
  onExitComplete,
}: ReviewFormDialogProps) => {
  const formId = useId();
  return (
    <Modal
      open={open}
      onOpenChange={(details) => {
        if (!details.open) onClose();
      }}
      title={isEditing ? 'レビューを編集' : 'レビューを書く'}
      description={scenarioName}
      alert={error}
      onExitComplete={onExitComplete}
      mobileSheet
      footer={
        <>
          <ModalDismissButton onClick={onClose}>キャンセル</ModalDismissButton>
          <Button
            ref={submitRef}
            type="submit"
            form={formId}
            status="primary"
            size="md"
          >
            {isEditing ? '保存する' : '投稿する'}
          </Button>
        </>
      }
    >
      <ReviewForm
        id={formId}
        initialValues={initialValues}
        onSubmit={(values) => onSubmit(values)}
      />
    </Modal>
  );
};

export type { ReviewFormDialogProps };
