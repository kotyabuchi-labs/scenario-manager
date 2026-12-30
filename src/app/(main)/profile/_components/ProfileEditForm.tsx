'use client';

import { useId, useState, useTransition } from 'react';
import { useFormContext } from 'react-hook-form';
import { isNil } from 'ramda';

import { updateProfile } from '../actions';
import { ChannelTemplatesEntry } from './ChannelTemplatesEntry';
import { PolicyLinks } from './PolicyLinks';
import { ProfileAccountSection } from './ProfileAccountSection';
import { ProfileBasicSection } from './ProfileBasicSection';
import { ProfileFormFooter } from './ProfileFormFooter';
import { ProfileNotificationSection } from './ProfileNotificationSection';
import { PROFILE_SAVE_FAILED_MESSAGE, profileFormSchema } from './schema';
import * as styles from './styles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { useFormDraft } from '@/hooks/useFormDraft';
import { isLoginExpired, saveFailureMessage } from '@/lib/saveFailureMessage';

import type { ComponentProps } from 'react';
import type { UserRow } from '@/db/helpers';
import type { ProfileAccount } from '../viewModel';
import type { ProfileFormFooterProps } from './ProfileFormFooter';
import type { ProfileFormValues } from './schema';

type ProfileEditFormProps = {
  discordDmEnabled: UserRow['discordDmEnabled'];
  channelTemplateCount: ComponentProps<
    typeof ChannelTemplatesEntry
  >['templateCount'];
  account: ProfileAccount;
};

const parseProfileDraft = (value: unknown) =>
  profileFormSchema.safeParse(value).data;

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
  return null;
};

/** 編集フォームの送信・取り消しを扱い、結果は下部に、欄が原因の失敗はその欄の下に表示する。 */
export const ProfileEditForm = ({
  discordDmEnabled,
  channelTemplateCount,
  account,
}: ProfileEditFormProps) => {
  const {
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useFormContext<ProfileFormValues>();
  const formId = useId();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: 'profile',
    parse: parseProfileDraft,
    onRestore: (draft) => reset(draft, { keepDefaultValues: true }),
  });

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
            removeDraft();
            reset(values);
            setFeedback({ success: true });
          } else if (isLoginExpired(result.error)) {
            keepDraftForLogin('プロフィールを更新できませんでした', values);
          } else if (!('reason' in result.error) && result.error.field) {
            setError(
              result.error.field,
              { message: result.error.message },
              { shouldFocus: true },
            );
          } else {
            setFeedback({
              success: false,
              message:
                'reason' in result.error
                  ? saveFailureMessage(
                      PROFILE_SAVE_FAILED_MESSAGE,
                      result.error,
                    )
                  : result.error.message,
            });
          }
        } catch {
          setFeedback({
            success: false,
            message: PROFILE_SAVE_FAILED_MESSAGE,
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
    <div className={styles.editor}>
      <BrowsePanel
        layout="list"
        overlay={
          <ProfileFormFooter
            formId={formId}
            status={getStatus(hasErrors, isDirty, isPending, feedback)}
            isSaveBlocked={isSaveBlocked}
            isResetBlocked={isResetBlocked}
            onReset={handleReset}
          />
        }
      >
        <div className={styles.form_sections}>
          {/* すぐ保存する通知とログアウトは、フォームの送信に巻き込まないよう外に置く */}
          <form
            id={formId}
            aria-label="プロフィールを編集"
            noValidate
            onSubmit={handleSave}
            onChange={() => setFeedback(null)}
          >
            <ProfileBasicSection isPending={isBusy} />
          </form>
          <ProfileNotificationSection discordDmEnabled={discordDmEnabled} />
          <ChannelTemplatesEntry templateCount={channelTemplateCount} />
          <ProfileAccountSection {...account} isSaving={isBusy} />
          <PolicyLinks />
        </div>
      </BrowsePanel>
    </div>
  );
};
