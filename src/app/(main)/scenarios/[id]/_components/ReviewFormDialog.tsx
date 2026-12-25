'use client';

import { type RefObject, useId } from 'react';
import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import {
  type ReviewFormInput,
  type ReviewFormValues,
  reviewFormSchema,
} from '../schema';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Modal, ModalDismissButton } from '@/components/elements/modal';
import { RatingInput } from '@/components/elements/rating-input';
import { Textarea } from '@/components/elements/textarea';

type ReviewFormDialogProps = {
  open: boolean;
  onClose: () => void;
  scenarioName: string;
  isEditing: boolean;
  /** 開いたときに入れておく内容。入れ替えるときは key を変えて作り直す */
  initialValues: ReviewFormValues;
  onSubmit: (values: ReviewFormValues) => void;
  /** 保存できなかった理由 */
  error: string | null;
  /** 送信のボタン。ログインの案内を閉じたあとのフォーカスの戻り先に使う */
  submitRef: RefObject<HTMLButtonElement | null>;
  /** 閉じ終わったとき */
  onExitComplete: () => void;
};

/** レビューを書く・編集するフォーム。閉じても、作り直すまで入力を保つ。 */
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
  const openCommentId = `${formId}-open`;
  const openCommentErrorId = `${openCommentId}-error`;
  const spoilerCommentId = `${formId}-spoiler`;
  const spoilerCommentErrorId = `${spoilerCommentId}-error`;
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReviewFormInput, unknown, ReviewFormValues>({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: {
      rating: initialValues.rating,
      openComment: initialValues.openComment ?? '',
      spoilerComment: initialValues.spoilerComment ?? '',
    },
  });
  const { field: rating } = useController({ control, name: 'rating' });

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
      <form
        id={formId}
        onSubmit={handleSubmit((values) => onSubmit(values))}
        className={styles.reviewForm}
        noValidate
      >
        <RatingInput
          label={
            <>
              評価<span className={styles.reviewForm_optional}>任意</span>
            </>
          }
          value={rating.value ?? null}
          onChange={rating.onChange}
        />
        <FormField
          id={openCommentId}
          label="公開コメント"
          labelAside={<span className={styles.reviewForm_optional}>任意</span>}
          error={errors.openComment}
          errorId={openCommentErrorId}
        >
          <Textarea
            {...register('openComment')}
            id={openCommentId}
            focusStyle="field"
            rows={4}
            placeholder="雰囲気・難しさ・おすすめしたい人など。ネタバレは下の欄に書いてください。"
            aria-invalid={!isNil(errors.openComment)}
            aria-describedby={
              isNil(errors.openComment) ? undefined : openCommentErrorId
            }
          />
        </FormField>
        <FormField
          id={spoilerCommentId}
          label="ネタバレを含む感想"
          labelAside={<span className={styles.reviewForm_optional}>任意</span>}
          error={errors.spoilerComment}
          errorId={spoilerCommentErrorId}
        >
          <Textarea
            {...register('spoilerComment')}
            id={spoilerCommentId}
            focusStyle="field"
            rows={4}
            placeholder="読む人が「表示する」を押すまで隠れます。"
            aria-invalid={!isNil(errors.spoilerComment)}
            aria-describedby={
              isNil(errors.spoilerComment) ? undefined : spoilerCommentErrorId
            }
          />
        </FormField>
      </form>
    </Modal>
  );
};

export type { ReviewFormDialogProps };
