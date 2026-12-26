'use client';

import { useId, useState, useTransition } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MagnifyingGlass, Trash } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { BASIC_INFO_FAILED_MESSAGE } from '../../messages';
import {
  type SessionBasicInfoValues,
  sessionBasicInfoSchema,
} from '../../schema';
import * as styles from '../../styles';
import { useFocusOnSaveError } from '../useFocusOnSaveError';

import { markSessionListsDirty } from '@/app/(main)/sessions/listQueries';
import { ScenarioSearchModal } from '@/app/(main)/sessions/new/_components/ScenarioSelectSection/ScenarioSearchModal';
import {
  SESSION_VISIBILITY_NOTES,
  SessionVisibilityField,
} from '@/components/blocks/SessionVisibilityField';
import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field/form-field';
import { Input } from '@/components/elements/input';
import { NumberInput } from '@/components/elements/number-input';
import { Switch } from '@/components/elements/switch';
import { Textarea } from '@/components/elements/textarea/textarea';
import { isLoginExpired } from '@/lib/saveFailureMessage';

import type { RefObject } from 'react';
import type { ScenarioSummary } from '@/app/(main)/sessions/new/interface';
import type { ScenarioSystem, SessionDetailView } from '../../../interface';
import type { updateBasicInfoAction } from '../../actions';
import type { BasicInfoDraft } from '../../sessionFormDrafts';

type BasicInfoEditFormProps = {
  sessionId: string;
  initialValues: SessionBasicInfoValues;
  expectedUpdatedAt: string;
  onUpdate: typeof updateBasicInfoAction;
  /** ログインし直したあとに戻す入力 */
  draft?: BasicInfoDraft | undefined;
  /** ログインが切れていて保存できなかったときに、入力と、案内を閉じたあとのフォーカスの戻り先を渡す */
  onLoginExpired: (
    draft: BasicInfoDraft,
    finalFocusRef: RefObject<HTMLElement | null>,
  ) => void;
  onSaved: () => void;
  onCancel: () => void;
  onOptimisticUpdate: (
    data: SessionBasicInfoValues,
    scenarioName: string,
  ) => void;
  /** 現在のシナリオ情報 */
  scenario?: SessionDetailView['scenario'];
  /** シナリオ変更可能な場合にシステム一覧を渡す */
  systems?: ScenarioSystem[] | undefined;
};

export const BasicInfoEditForm = ({
  sessionId,
  initialValues,
  expectedUpdatedAt,
  onUpdate,
  draft,
  onLoginExpired,
  onSaved,
  onCancel,
  onOptimisticUpdate,
  scenario,
  systems,
}: BasicInfoEditFormProps) => {
  const visibilityNoteId = useId();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const saveButtonRef = useFocusOnSaveError(isPending, serverError);
  const [isScenarioModalOpen, setIsScenarioModalOpen] = useState(false);
  /** 表示用のシナリオ名（RHF外で管理。名前はフォーム値ではない） */
  const [displayScenarioName, setDisplayScenarioName] = useState(
    draft?.scenarioName ?? scenario?.name ?? 'シナリオ未設定',
  );

  const canEditScenario = !isNil(systems);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
    watch,
    setValue,
    resetField,
  } = useForm<SessionBasicInfoValues>({
    resolver: zodResolver(sessionBasicInfoSchema),
    defaultValues: draft?.values ?? initialValues,
  });

  const watchedScenarioId = watch('scenarioId');

  const handleScenarioSelect = (selected: ScenarioSummary) => {
    setValue('scenarioId', selected.scenarioId, { shouldDirty: true });
    setDisplayScenarioName(selected.name);
    setIsScenarioModalOpen(false);
  };

  const handleScenarioRemove = () => {
    setValue('scenarioId', null, { shouldDirty: true });
    setDisplayScenarioName('シナリオ未設定');
  };

  const handleCancel = () => {
    setDisplayScenarioName(scenario?.name ?? 'シナリオ未設定');
    onCancel();
  };

  const watchedDescription = watch('sessionDescription');
  const watchedVisibility = watch('visibility');

  const onSubmit = (data: SessionBasicInfoValues) => {
    setServerError(null);

    startTransition(async () => {
      onOptimisticUpdate(data, displayScenarioName);
      try {
        const result = await onUpdate(sessionId, expectedUpdatedAt, data);
        if (result.success) {
          markSessionListsDirty();
          onSaved();
          return;
        }
        if (isLoginExpired(result.error)) {
          onLoginExpired(
            {
              values: data,
              scenarioName: displayScenarioName,
              updatedAt: expectedUpdatedAt,
            },
            saveButtonRef,
          );
          return;
        }
        setServerError(result.error.message);
      } catch {
        setServerError(BASIC_INFO_FAILED_MESSAGE);
      }
      resetField('visibility', { defaultValue: initialValues.visibility });
    });
  };

  return (
    // 保存中は、親が変えた値を表示する。シナリオ名などの状態を失わないよう、外さずに隠す
    <form
      hidden={isPending}
      onSubmit={handleSubmit(onSubmit)}
      className={styles.basicInfoEdit_form}
    >
      {/* シナリオ変更 */}
      {canEditScenario && (
        <div className={styles.basicInfoEdit_scenarioField}>
          <p className={styles.basicInfoEdit_scenarioLabel}>シナリオ</p>
          <div className={styles.basicInfoEdit_scenarioValue}>
            <p className={styles.info_valueText}>{displayScenarioName}</p>
            <div className={styles.basicInfoEdit_scenarioActions}>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                status="secondary"
                prefix={<MagnifyingGlass size={14} />}
                onClick={() => setIsScenarioModalOpen(true)}
                aria-label="シナリオを変更"
              >
                変更
              </Button>
              {!isNil(watchedScenarioId) && (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  status="danger"
                  prefix={<Trash size={14} />}
                  onClick={handleScenarioRemove}
                  aria-label="シナリオを解除"
                >
                  解除
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <FormField
        id="sessionName"
        label="セッション名"
        required
        error={errors.sessionName}
      >
        <Input id="sessionName" maxLength={100} {...register('sessionName')} />
      </FormField>

      <FormField
        id="sessionDescription"
        label="募集文"
        required
        error={errors.sessionDescription}
      >
        <Textarea
          id="sessionDescription"
          rows={4}
          maxLength={500}
          {...register('sessionDescription')}
        />
        <span className={styles.basicInfoEdit_charCount}>
          {watchedDescription.length} / 500
        </span>
      </FormField>

      <FormField
        label="参加上限数"
        error={errors.maxParticipantCount}
        hint="0 = 制限なし"
      >
        <div className={styles.basicInfoEdit_narrowNumber}>
          <Controller
            name="maxParticipantCount"
            control={control}
            render={({ field }) => (
              <NumberInput
                aria-label="参加上限数"
                value={field.value != null ? String(field.value) : ''}
                onValueChange={(d) => {
                  field.onChange(
                    Number.isNaN(d.valueAsNumber) ? 0 : d.valueAsNumber,
                  );
                }}
                min={0}
                max={20}
              />
            )}
          />
        </div>
      </FormField>

      <div className={styles.basicInfoEdit_switchRow}>
        <Controller
          name="isBeginnerFriendly"
          control={control}
          render={({ field }) => (
            <Switch
              checked={field.value}
              onCheckedChange={(d) => field.onChange(d.checked)}
            >
              初心者歓迎
            </Switch>
          )}
        />
      </div>

      <Controller
        name="visibility"
        control={control}
        render={({ field }) => (
          <SessionVisibilityField
            value={field.value}
            onChange={(visibility) => field.onChange(visibility)}
            describedBy={visibilityNoteId}
          />
        )}
      />

      <p id={visibilityNoteId} className={styles.basicInfoEdit_note}>
        {SESSION_VISIBILITY_NOTES[watchedVisibility]}
      </p>

      {!isNil(serverError) && (
        <p role="alert" className={styles.basicInfoEdit_error}>
          {serverError}
        </p>
      )}

      <div className={styles.basicInfoEdit_actions}>
        <Button
          type="button"
          variant="ghost"
          status="secondary"
          size="md"
          onClick={handleCancel}
        >
          キャンセル
        </Button>
        <Button ref={saveButtonRef} type="submit" variant="solid" size="md">
          保存
        </Button>
      </div>
      {/* シナリオ検索モーダル */}
      {canEditScenario && (
        <ScenarioSearchModal
          open={isScenarioModalOpen}
          onOpenChange={({ open }) => setIsScenarioModalOpen(open)}
          onSelect={handleScenarioSelect}
          systems={systems}
          invitedMembers={[]}
        />
      )}
    </form>
  );
};

export type { BasicInfoEditFormProps };
