'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LockSimple } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { updateStatusAction } from '../../actions';
import {
  ADMIN_SAVE_FAILED_MESSAGE,
  ADMIN_SAVE_UNCONFIRMED_MESSAGE,
} from '../../messages';
import { ADMIN_NOTE_MAX_LENGTH, adminSectionSchema } from '../schema';
import { FeedbackContextInfo } from './FeedbackContextInfo';
import { FeedbackElementInfo } from './FeedbackElementInfo';
import * as styles from './styles';

import { Button } from '@/components/elements/button/button';
import { Card } from '@/components/elements/card/card';
import { Divider } from '@/components/elements/Divider';
import { FormField } from '@/components/elements/form-field/form-field';
import { Textarea } from '@/components/elements/textarea/textarea';
import { ToggleGroup } from '@/components/elements/toggle-group';
import { FeedbackPriorities, FeedbackStatuses } from '@/db/enum';
import { useFormDraft } from '@/hooks/useFormDraft';
import { confirmRepeatableSave } from '@/lib/confirmSave';
import { isLoginExpired } from '@/lib/saveFailureMessage';

import type { FeedbackDetail } from '../../interface';
import type { AdminSectionFormValues } from '../schema';

const statusItems = Object.values(FeedbackStatuses).map(({ value, label }) => ({
  value,
  item: label,
  label,
}));

const SAVE_RESULT_MESSAGES = {
  success: '保存しました',
  error: ADMIN_SAVE_FAILED_MESSAGE,
  unconfirmed: ADMIN_SAVE_UNCONFIRMED_MESSAGE,
};

const UNSET_PRIORITY = 'unset';

const priorityItems = [
  { value: UNSET_PRIORITY, item: '未設定', label: '未設定' },
  ...Object.values(FeedbackPriorities).map(({ value, label }) => ({
    value,
    item: label,
    label,
  })),
];

const parseAdminDraft = (value: unknown) =>
  adminSectionSchema.safeParse(value).data;

type AdminSectionProps = {
  feedback: Pick<
    FeedbackDetail,
    | 'feedbackId'
    | 'status'
    | 'priority'
    | 'adminNote'
    | 'pageUrl'
    | 'browserInfo'
    | 'appVersion'
    | 'element'
    | 'createdAt'
  >;
  onOptimisticSave: (values: AdminSectionFormValues) => void;
};

/** 運営用のフォーム。保存結果はフォーム内に表示する。 */
export const AdminSection = ({
  feedback,
  onOptimisticSave,
}: AdminSectionProps) => {
  const headingId = useId();
  const noteId = useId();
  const isSavingRef = useRef(false);
  const [isPending, startTransition] = useTransition();
  const [saveResult, setSaveResult] = useState<
    keyof typeof SAVE_RESULT_MESSAGES | null
  >(null);
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdminSectionFormValues>({
    resolver: zodResolver(adminSectionSchema),
    defaultValues: {
      status: feedback.status,
      priority: feedback.priority,
      adminNote: feedback.adminNote ?? '',
    },
  });

  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: `feedback-admin:${feedback.feedbackId}`,
    parse: parseAdminDraft,
    onRestore: (draft) => reset(draft, { keepDefaultValues: true }),
  });

  const handleSave = handleSubmit((values) => {
    if (isSavingRef.current || isPending) return;

    isSavingRef.current = true;
    setSaveResult(null);
    startTransition(async () => {
      onOptimisticSave(values);
      const result = await confirmRepeatableSave(() =>
        updateStatusAction(
          feedback.feedbackId,
          values.status,
          values.priority,
          values.adminNote,
        ),
      );
      if (!isNil(result) && !result.success && isLoginExpired(result.error)) {
        keepDraftForLogin(ADMIN_SAVE_FAILED_MESSAGE, values);
        isSavingRef.current = false;
        return;
      }
      startTransition(() => {
        if (isNil(result)) {
          // 選んだ値を残し、そのままもう一度保存できるようにする
          setSaveResult('unconfirmed');
          return;
        }
        if (result.success) {
          reset(values, { keepValues: true });
          removeDraft();
        } else {
          reset();
        }
        setSaveResult(result.success ? 'success' : 'error');
      });
      isSavingRef.current = false;
    });
  });

  return (
    <Card asChild padding="lg">
      <section aria-labelledby={headingId}>
        <div className={styles.adminSection_header}>
          <LockSimple size={16} aria-hidden="true" />
          <h2 id={headingId} className={styles.adminSection_title}>
            管理者設定
          </h2>
          <span className={styles.adminSection_visibility}>運営だけに表示</span>
        </div>

        <form
          className={styles.adminSection_form}
          onSubmit={(event) => {
            if (isSavingRef.current || isPending) {
              event.preventDefault();
              return;
            }
            void handleSave(event);
          }}
        >
          <FormField label="ステータスを変更" error={errors.status}>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <ToggleGroup
                  aria-label="ステータスを変更"
                  variant="wrapped"
                  items={statusItems}
                  value={field.value}
                  onValueChange={({ value }) => {
                    if (value) field.onChange(value);
                  }}
                />
              )}
            />
          </FormField>

          <FormField label="優先度" error={errors.priority}>
            <Controller
              control={control}
              name="priority"
              render={({ field }) => (
                <ToggleGroup
                  aria-label="優先度"
                  variant="wrapped"
                  items={priorityItems}
                  value={field.value ?? UNSET_PRIORITY}
                  onValueChange={({ value }) => {
                    if (value) {
                      field.onChange(value === UNSET_PRIORITY ? null : value);
                    }
                  }}
                />
              )}
            />
          </FormField>

          <FormField
            id={noteId}
            label="運営メモ（非公開）"
            error={errors.adminNote}
          >
            <Textarea
              id={noteId}
              {...register('adminNote')}
              aria-invalid={Boolean(errors.adminNote)}
              rows={3}
              maxLength={ADMIN_NOTE_MAX_LENGTH}
            />
          </FormField>

          <div className={styles.adminSection_actions}>
            <div
              aria-live="polite"
              className={styles.adminSection_result({
                isError: saveResult !== 'success',
              })}
            >
              {isNil(saveResult) ? null : SAVE_RESULT_MESSAGES[saveResult]}
            </div>
            <Button
              type="submit"
              status="primary"
              size="md"
              aria-disabled={isPending}
            >
              {isPending ? '保存中...' : '保存'}
            </Button>
          </div>
        </form>

        <Divider className={styles.adminSection_divider} />
        <FeedbackContextInfo context={feedback} />
        {isNil(feedback.element) ? null : (
          <>
            <Divider className={styles.adminSection_divider} />
            <FeedbackElementInfo
              element={feedback.element}
              pickedAt={feedback.createdAt}
            />
          </>
        )}
      </section>
    </Card>
  );
};
