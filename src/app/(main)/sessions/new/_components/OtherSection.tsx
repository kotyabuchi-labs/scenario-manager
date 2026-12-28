'use client';

import { useEffect, useId, useRef } from 'react';
import {
  Controller,
  useFieldArray,
  useFormContext,
  useWatch,
} from 'react-hook-form';
import { PlusIcon, TrashIcon } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { SessionVisibilityField } from '@/components/blocks/SessionVisibilityField';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { FieldError } from '@/components/elements/field-error/field-error';
import { FormField } from '@/components/elements/form-field';
import { IconButton } from '@/components/elements/icon-button/icon-button';
import { Input } from '@/components/elements/input';
import { NumberInput } from '@/components/elements/number-input';
import { Switch } from '@/components/elements/switch';

import type { SessionFormInput } from '../schema';

const emptySchedule = { from: '', to: '' };

type OtherSectionProps = {
  id?: string;
  /** 選んだ公開範囲の説明を書いた要素の id */
  visibilityNoteId?: string | undefined;
};

export const OtherSection = ({ id, visibilityNoteId }: OtherSectionProps) => {
  const headingId = useId();
  const dateLabelId = useId();
  const dateDescriptionId = useId();
  const beginnerLabelId = useId();
  const beginnerDescriptionId = useId();
  const {
    control,
    getValues,
    register,
    setValue,
    formState: { errors },
  } = useFormContext<SessionFormInput>();
  const scheduleType = useWatch({ name: 'scheduleType', control });
  const scheduleCandidates = useWatch({ name: 'scheduleCandidates', control });
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'scheduleCandidates',
  });
  const lastAutoAppendId = useRef<string | null>(null);

  useEffect(() => {
    if (scheduleType !== 'specify') {
      if (fields.length > 0) replace([]);
      lastAutoAppendId.current = null;
      return;
    }

    const lastField = fields.at(-1);
    if (isNil(lastField)) {
      if (!getValues('scheduleCandidates')?.length) {
        append(emptySchedule, { shouldFocus: false });
      }
      return;
    }

    // 入力した行の下に空欄を補う。自動で足した空欄を削除した場合は同じ行を再追加しない。
    const from = scheduleCandidates?.[fields.length - 1]?.from.trim();
    if (from && lastAutoAppendId.current !== lastField.id) {
      lastAutoAppendId.current = lastField.id;
      append(emptySchedule, { shouldFocus: false });
    }
  }, [append, fields, getValues, replace, scheduleCandidates, scheduleType]);

  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={creationLayout.creationSection}
    >
      <h2 id={headingId} className={creationLayout.creationSectionHeading}>
        日程と募集の設定
      </h2>

      <div className={styles.settingSurface}>
        <div className={styles.settingRow}>
          <div className={styles.settingText}>
            <span id={dateLabelId} className={styles.settingTitle}>
              開催日時を指定
            </span>
            <p id={dateDescriptionId} className={styles.settingDescription}>
              オフにすると、参加者のスケジュールを集めてから日程を決めます
            </p>
          </div>
          <Controller
            name="scheduleType"
            control={control}
            render={({ field }) => (
              <Switch
                checked={field.value === 'specify'}
                onCheckedChange={({ checked }) => {
                  field.onChange(checked ? 'specify' : 'later');
                  if (!checked) setValue('scheduledAt', null);
                }}
                ariaLabelledBy={dateLabelId}
                ariaDescribedBy={dateDescriptionId}
              />
            )}
          />
        </div>

        {scheduleType === 'specify' && (
          <div className={styles.scheduleList}>
            <FormField
              label="日時の入力"
              hideLegend
              error={errors.scheduleCandidates?.root}
            >
              {fields.map((field, index) => {
                const candidate = scheduleCandidates?.[index];
                const hasValue = Boolean(
                  candidate?.from.trim() || candidate?.to?.trim(),
                );
                const canRemove = hasValue || fields.length > 1;
                const rowError = errors.scheduleCandidates?.[index];
                return (
                  <div key={field.id}>
                    <div
                      className={styles.scheduleRow}
                      data-can-remove={canRemove}
                    >
                      <div className={styles.scheduleRange}>
                        <Input
                          type="datetime-local"
                          size="form"
                          aria-label={`開催開始日時 ${index + 1}`}
                          aria-invalid={Boolean(rowError)}
                          {...register(`scheduleCandidates.${index}.from`)}
                          focusStyle="field"
                        />
                        <span
                          className={styles.scheduleSeparator}
                          aria-hidden="true"
                        >
                          〜
                        </span>
                        <Input
                          type="datetime-local"
                          size="form"
                          aria-label={`開催終了日時 ${index + 1}`}
                          aria-invalid={Boolean(rowError)}
                          {...register(`scheduleCandidates.${index}.to`)}
                          focusStyle="field"
                        />
                      </div>
                      <span className={styles.scheduleRemove}>
                        <IconButton
                          type="button"
                          variant="ghost"
                          status="secondary"
                          size="xs"
                          aria-label={`日時を削除 ${index + 1}`}
                          onClick={() => remove(index)}
                          disabled={!canRemove}
                        >
                          <TrashIcon aria-hidden="true" />
                        </IconButton>
                      </span>
                    </div>
                    {rowError?.message && <FieldError error={rowError} />}
                  </div>
                );
              })}
            </FormField>
            <Button
              type="button"
              variant="text"
              status="secondary"
              size="sm"
              className={styles.scheduleAdd}
              prefix={<PlusIcon aria-hidden="true" />}
              onClick={() =>
                append(emptySchedule, {
                  focusName: `scheduleCandidates.${fields.length}.from`,
                })
              }
            >
              日時を追加
            </Button>
          </div>
        )}
      </div>

      <div className={styles.recruitmentFields}>
        <FormField id="tools" label="使用ツール" error={errors.tools}>
          <Input
            size="form"
            focusStyle="field"
            id="tools"
            {...register('tools')}
            placeholder="例: Discord + ココフォリア"
            maxLength={200}
          />
        </FormField>

        <FormField label="追加募集人数" error={errors.recruitedPlayerCount}>
          <div className={styles.recruitmentCount}>
            <Controller
              name="recruitedPlayerCount"
              control={control}
              render={({ field }) => (
                <NumberInput
                  size="form"
                  focusStyle="field"
                  aria-label="追加募集人数"
                  value={isNil(field.value) ? '' : String(field.value)}
                  onValueChange={({ valueAsNumber }) =>
                    field.onChange(
                      Number.isNaN(valueAsNumber) ? null : valueAsNumber,
                    )
                  }
                  min={0}
                  max={10}
                />
              )}
            />
            <span aria-hidden="true">人</span>
          </div>
        </FormField>
      </div>

      <div className={styles.settingSurface}>
        <div className={styles.settingRow}>
          <div className={styles.settingText}>
            <div className={styles.beginnerTitle}>
              <span id={beginnerLabelId} className={styles.settingTitle}>
                初心者歓迎
              </span>
              <Badge size="xs" variant="muted">
                おすすめ
              </Badge>
            </div>
            <p id={beginnerDescriptionId} className={styles.settingDescription}>
              募集一覧で目印が付きます
            </p>
          </div>
          <Controller
            name="isBeginnerFriendly"
            control={control}
            render={({ field }) => (
              <Switch
                checked={field.value ?? false}
                onCheckedChange={({ checked }) => field.onChange(checked)}
                ariaLabelledBy={beginnerLabelId}
                ariaDescribedBy={beginnerDescriptionId}
              />
            )}
          />
        </div>
      </div>

      <div className={styles.visibilityField}>
        <Controller
          name="visibility"
          control={control}
          render={({ field }) => (
            <SessionVisibilityField
              value={field.value}
              onChange={(visibility) => field.onChange(visibility)}
              orientation="horizontal"
              describedBy={visibilityNoteId}
            />
          )}
        />
      </div>
    </section>
  );
};
