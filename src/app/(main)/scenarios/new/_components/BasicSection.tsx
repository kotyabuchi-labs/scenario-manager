'use client';

import { useId } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';

import { HandoutTypeField } from '../../_components/ScenarioFormFields/HandoutTypeField';
import { ScenarioThumbnailField } from '../../_components/ScenarioFormFields/ScenarioThumbnailField';
import { creationSections } from '../creationSections';
import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { Select } from '@/components/elements/select';

import type { FieldErrors } from 'react-hook-form';
import type { FileUploadFileAcceptDetails } from '@/components/elements/file-upload';
import type { ScenarioSystem } from '../../interface';
import type { ScenarioFormInput } from './schema';

type BasicSectionProps = {
  systems: readonly Pick<ScenarioSystem, 'systemId' | 'name'>[];
  errors: FieldErrors<ScenarioFormInput>;
  previewUrl?: string | null;
  onImageSelect: (details: FileUploadFileAcceptDetails) => void;
  onImageRemove: () => void;
};

export const BasicSection = ({
  systems,
  errors,
  previewUrl,
  onImageSelect,
  onImageRemove,
}: BasicSectionProps) => {
  const { register, control } = useFormContext<ScenarioFormInput>();
  const imageUrl = useWatch({ control, name: 'scenarioImageUrl' });
  const headingId = useId();
  const nameErrorId = useId();
  const systemErrorId = useId();
  const authorErrorId = useId();
  const { id, label } = creationSections.basic;
  const systemItems = systems.map(({ systemId, name }) => ({
    label: name,
    value: systemId,
  }));

  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={creationLayout.creationSection}
    >
      <h2 id={headingId} className={creationLayout.creationSectionHeading}>
        {label}
      </h2>

      <div className={styles.basicMain}>
        <ScenarioThumbnailField
          value={previewUrl || imageUrl || null}
          onChange={onImageSelect}
          onRemove={onImageRemove}
          error={errors.scenarioImage ?? errors.scenarioImageUrl}
        />
        <div className={styles.basicFields}>
          <FormField
            id="name"
            label="シナリオ名"
            required
            requiredText="必須"
            error={errors.name}
            errorId={nameErrorId}
          >
            <Input
              id="name"
              size="form"
              focusStyle="field"
              aria-label="シナリオ名"
              aria-required="true"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name?.message ? nameErrorId : undefined}
              {...register('name')}
              maxLength={100}
            />
          </FormField>

          <div className={styles.basicDetails}>
            <FormField
              label="ゲームシステム"
              required
              requiredText="必須"
              error={errors.scenarioSystemId}
              errorId={systemErrorId}
            >
              <Controller
                name="scenarioSystemId"
                control={control}
                render={({ field }) => (
                  <Select
                    name={field.name}
                    aria-label="ゲームシステム"
                    aria-describedby={
                      errors.scenarioSystemId?.message
                        ? systemErrorId
                        : undefined
                    }
                    required
                    invalid={Boolean(errors.scenarioSystemId)}
                    size="lg"
                    focusStyle="field"
                    items={systemItems}
                    value={field.value ? [field.value] : []}
                    onValueChange={({ value }) =>
                      field.onChange(value[0] ?? '')
                    }
                    onBlur={field.onBlur}
                  />
                )}
              />
            </FormField>

            <FormField
              id="author"
              label="作者名"
              error={errors.author}
              errorId={authorErrorId}
            >
              <Input
                id="author"
                size="form"
                focusStyle="field"
                aria-invalid={Boolean(errors.author)}
                aria-describedby={
                  errors.author?.message ? authorErrorId : undefined
                }
                {...register('author')}
                placeholder="作者名を入力"
                maxLength={100}
              />
            </FormField>
          </div>
        </div>
      </div>

      <Controller
        name="handoutType"
        control={control}
        render={({ field }) => (
          <HandoutTypeField
            value={field.value}
            onChange={field.onChange}
            error={errors.handoutType}
          />
        )}
      />
    </section>
  );
};
