'use client';

import { useEffect, useId, useState, useTransition } from 'react';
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
import { SessionVisibilityField } from '@/components/blocks/SessionVisibilityField';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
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
  /** 1以上で、変わるたびに参加上限の人数にフォーカスする（満席のダイアログから来たとき） */
  capacityFocusKey?: number;
};

/** 参加上限なし */
const NO_CAPACITY = 0;
const DEFAULT_CAPACITY = 4;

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
  capacityFocusKey = 0,
}: BasicInfoEditFormProps) => {
  const capacityInputId = useId();
  const capacityErrorId = `${capacityInputId}-error`;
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

  /** 参加上限をオフにして戻したときに入れる人数 */
  const [lastCapacity, setLastCapacity] = useState(
    initialValues.maxParticipantCount || DEFAULT_CAPACITY,
  );
  useEffect(() => {
    if (capacityFocusKey > 0) document.getElementById(capacityInputId)?.focus();
  }, [capacityFocusKey, capacityInputId]);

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

      <Controller
        name="maxParticipantCount"
        control={control}
        render={({ field, fieldState }) => (
          <div className={styles.basicInfoEdit_capacity}>
            <div className={styles.basicInfoEdit_switchRow}>
              <Switch
                role="switch"
                checked={field.value !== NO_CAPACITY}
                onCheckedChange={({ checked }) =>
                  field.onChange(checked ? lastCapacity : NO_CAPACITY)
                }
              >
                参加上限
              </Switch>
            </div>
            {field.value === NO_CAPACITY ? null : (
              <>
                <div className={styles.basicInfoEdit_narrowNumber}>
                  <NumberInput
                    ids={{ input: capacityInputId }}
                    aria-label="参加上限の人数"
                    aria-describedby={
                      isNil(fieldState.error) ? undefined : capacityErrorId
                    }
                    invalid={!isNil(fieldState.error)}
                    value={Number.isNaN(field.value) ? '' : String(field.value)}
                    onValueChange={({ valueAsNumber }) => {
                      field.onChange(valueAsNumber);
                      if (valueAsNumber > 0) setLastCapacity(valueAsNumber);
                    }}
                    min={1}
                    max={20}
                  />
                  <span aria-hidden="true">人</span>
                </div>
                {isNil(fieldState.error) ? null : (
                  <FieldError id={capacityErrorId} error={fieldState.error} />
                )}
              </>
            )}
          </div>
        )}
      />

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
          />
        )}
      />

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
