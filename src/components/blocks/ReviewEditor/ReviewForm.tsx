'use client';

import { useId } from 'react';
import { useController, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isNil } from 'ramda';

import * as styles from './styles';

import {
  type ReviewFormInput,
  type ReviewFormValues,
  reviewFormSchema,
} from '@/app/(main)/scenarios/[id]/schema';
import { FormField } from '@/components/elements/form-field';
import { RatingInput } from '@/components/elements/rating-input';
import { Textarea } from '@/components/elements/textarea';

import type { PropsWithChildren } from 'react';

type ReviewFormProps = PropsWithChildren<{
  /** フォームの外に置いた送信ボタンと結ぶ ID */
  id?: string;
  /** 最初に入れておく内容。入れ替えるときは key を変えて作り直す */
  initialValues: ReviewFormValues;
  onSubmit: (values: ReviewFormValues) => void;
}>;

/** レビューの評価と感想の入力欄。children は欄の下に並べる。 */
export const ReviewForm = ({
  id,
  initialValues,
  onSubmit,
  children,
}: ReviewFormProps) => {
  const fieldId = useId();
  const openCommentId = `${fieldId}-open`;
  const openCommentErrorId = `${openCommentId}-error`;
  const spoilerCommentId = `${fieldId}-spoiler`;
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
    <form
      id={id}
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
      {children}
    </form>
  );
};

export type { ReviewFormProps };
