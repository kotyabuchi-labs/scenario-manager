'use client';

import { useState, useTransition } from 'react';
import { isNil } from 'ramda';

import { updateProfile } from '../actions';
import { ProfileAccountSection } from './ProfileAccountSection';
import { ProfileBasicSection } from './ProfileBasicSection';
import { ProfileFormFooter } from './ProfileFormFooter';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { ComponentProps } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { ProfileAccount } from '../viewModel';
import type { ProfileFormFooterProps } from './ProfileFormFooter';
import type { ProfileFormValues } from './schema';

type ProfileEditFormProps = {
  form: UseFormReturn<ProfileFormValues>;
  account: ProfileAccount;
};

type Feedback = { success: true } | { success: false; message: string };

const getStatus = (
  hasErrors: boolean,
  isDirty: boolean,
  isPending: boolean,
  feedback: Feedback | null,
): ProfileFormFooterProps['status'] => {
  if (hasErrors) {
    return { tone: 'error', message: '入力内容を直すと更新できます' };
  }
  if (isPending) {
    return { tone: 'neutral', message: 'プロフィールを更新しています' };
  }
  if (feedback?.success === false) {
    return { tone: 'error', message: feedback.message };
  }
  if (isDirty) {
    return { tone: 'dirty', message: '未保存の変更があります' };
  }
  if (feedback?.success) {
    return { tone: 'success', message: 'プロフィールを更新しました' };
  }
  return { tone: 'neutral', message: '変更はありません' };
};

/** 編集フォームの送信・取り消しを扱う。結果は下部に、欄が原因の失敗はその欄の下に表示する。 */
export const ProfileEditForm = ({ form, account }: ProfileEditFormProps) => {
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = form;
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const isBusy = isPending || isSubmitting;
  const hasErrors = !isNil(errors.nickname ?? errors.userName ?? errors.bio);
  const isResetBlocked = !isDirty || isBusy;
  const isSaveBlocked = isResetBlocked || hasErrors;

  const handleSave: NonNullable<ComponentProps<'form'>['onSubmit']> = (
    event,
  ) => {
    if (isSaveBlocked) {
      event.preventDefault();
      return;
    }

    void handleSubmit((values) => {
      startTransition(async () => {
        setFeedback(null);
        try {
          const result = await updateProfile(values);
          if (result.success) {
            reset(values);
            setFeedback({ success: true });
          } else if (isNil(result.error.field)) {
            setFeedback({ success: false, message: result.error.message });
          } else {
            setError(
              result.error.field,
              { message: result.error.message },
              { shouldFocus: true },
            );
          }
        } catch {
          setFeedback({
            success: false,
            message: 'プロフィールの更新に失敗しました',
          });
        }
      });
    })(event);
  };

  const handleReset = () => {
    reset();
    setFeedback(null);
  };

  return (
    <form
      aria-label="プロフィールを編集"
      className={styles.form}
      noValidate
      onSubmit={handleSave}
      onChange={() => setFeedback(null)}
    >
      <BrowsePanel
        layout="list"
        overlay={
          <ProfileFormFooter
            status={getStatus(hasErrors, isDirty, isPending, feedback)}
            isSaveBlocked={isSaveBlocked}
            isResetBlocked={isResetBlocked}
            onReset={handleReset}
          />
        }
      >
        <div className={styles.form_sections}>
          <ProfileBasicSection
            control={control}
            register={register}
            errors={errors}
            isPending={isBusy}
          />
          <ProfileAccountSection {...account} isSaving={isBusy} />
        </div>
      </BrowsePanel>
    </form>
  );
};
