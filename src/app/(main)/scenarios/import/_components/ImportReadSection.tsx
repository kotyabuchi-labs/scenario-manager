'use client';

import { useId } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { isNil } from 'ramda';

import { PlayRangeField } from '../../_components/ScenarioFormFields/PlayRangeField';
import { parseOptionalNumber } from '../../new/_components/schema';
import {
  getEditedFields,
  READ_FIELDS,
  toImportDefaults,
} from '../importReview';
import * as styles from './styles';

import * as creationLayout from '@/components/blocks/CreationLayout/styles';
import { Badge } from '@/components/elements/badge';
import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';

import type { FieldErrors } from 'react-hook-form';
import type { ParsedScenario } from '@/lib/scenario-fetcher/types';
import type { ImportFormInput } from './schema';

type ImportReadSectionProps = {
  parsed: ParsedScenario;
  errors: FieldErrors<ImportFormInput>;
};

const TEXT_FIELDS = [
  { field: 'name', label: 'シナリオ名', required: true },
  {
    field: 'author',
    label: '作者名',
    required: false,
    placeholder: '作者名を入力',
  },
] as const;

const RANGES = [
  { label: 'プレイ人数', unit: '人', min: 'minPlayer', max: 'maxPlayer' },
  { label: 'プレイ時間', unit: '時間', min: 'minPlaytime', max: 'maxPlaytime' },
] as const;

export const ImportReadSection = ({
  parsed,
  errors,
}: ImportReadSectionProps) => {
  const { register, control, setValue } = useFormContext<ImportFormInput>();
  const headingId = useId();
  const [name, author, minPlayer, maxPlayer, minPlaytime, maxPlaytime] =
    useWatch({
      control,
      name: [
        'name',
        'author',
        'minPlayer',
        'maxPlayer',
        'minPlaytime',
        'maxPlaytime',
      ],
    });
  const editedFields = getEditedFields(parsed, {
    name,
    author,
    minPlayer,
    maxPlayer,
    minPlaytime,
    maxPlaytime,
  });

  const renderFieldState = (
    field: keyof typeof READ_FIELDS,
    label: string,
    inputId: string,
  ) => {
    if (isNil(parsed[READ_FIELDS[field]])) return null;
    const isEdited = editedFields.includes(field);

    return (
      <span className={styles.reviewSection_fieldState}>
        <Badge variant={isEdited ? 'info' : 'success'} size="sm">
          {isEdited ? '直した' : '読み込み'}
        </Badge>
        {isEdited ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            status="secondary"
            aria-label={`${label}を元に戻す`}
            onClick={(event) => {
              setValue(field, toImportDefaults(parsed)[field], {
                shouldDirty: true,
                shouldValidate: true,
              });
              event.currentTarget.ownerDocument
                .getElementById(inputId)
                ?.focus();
            }}
          >
            元に戻す
          </Button>
        ) : null}
      </span>
    );
  };

  return (
    <section
      aria-labelledby={headingId}
      className={creationLayout.creationSection}
    >
      <div className={styles.reviewSection_intro}>
        <h2 id={headingId} className={creationLayout.creationSectionHeading}>
          読み込んだ項目
        </h2>
        <p className={styles.reviewSection_hint}>
          読み間違いがあれば直してから登録できます
        </p>
      </div>

      {TEXT_FIELDS.map(({ field, label, required, ...inputProps }) => {
        const errorId = `${headingId}-${field}-error`;
        return (
          <FormField
            key={field}
            id={field}
            label={label}
            labelAside={renderFieldState(field, label, field)}
            required={required}
            requiredText="必須"
            error={errors[field]}
            errorId={errorId}
          >
            <Input
              id={field}
              size="form"
              focusStyle="field"
              aria-label={label}
              aria-required={required || undefined}
              aria-invalid={Boolean(errors[field])}
              aria-describedby={errors[field]?.message ? errorId : undefined}
              {...register(field)}
              {...inputProps}
              maxLength={100}
            />
          </FormField>
        );
      })}

      <div className={styles.reviewSection_ranges}>
        {RANGES.map(({ label, unit, min, max }) => (
          <Controller
            key={min}
            name={min}
            control={control}
            render={({ field: minField }) => (
              <Controller
                name={max}
                control={control}
                render={({ field: maxField }) => (
                  <PlayRangeField
                    label={label}
                    unit={unit}
                    minValue={parseOptionalNumber(minField.value)}
                    maxValue={parseOptionalNumber(maxField.value)}
                    onMinChange={(value) => minField.onChange(value ?? '')}
                    onMaxChange={(value) => maxField.onChange(value ?? '')}
                    minError={errors[min]}
                    maxError={errors[max]}
                    renderBoundLabelAside={(bound, inputId) =>
                      bound === 'min'
                        ? renderFieldState(min, `最小${label}`, inputId)
                        : renderFieldState(max, `最大${label}`, inputId)
                    }
                  />
                )}
              />
            )}
          />
        ))}
      </div>
    </section>
  );
};
