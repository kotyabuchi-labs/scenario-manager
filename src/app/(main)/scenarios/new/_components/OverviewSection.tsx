'use client';

import { useId } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';

import { TagToggleField } from '../../_components/ScenarioFormFields/TagToggleField';
import { creationSections } from '../creationSections';
import { SCENARIO_DESCRIPTION_MAX_LENGTH } from './schema';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { FormField } from '@/components/elements/form-field';
import { Textarea } from '@/components/elements/textarea';

import type { FieldErrors } from 'react-hook-form';
import type { Tag } from '../../interface';
import type { ScenarioFormInput } from './schema';

type OverviewSectionProps = {
  tags: readonly Pick<Tag, 'tagId' | 'name'>[];
  errors: FieldErrors<ScenarioFormInput>;
};

export const OverviewSection = ({ tags, errors }: OverviewSectionProps) => {
  const { register, control } = useFormContext<ScenarioFormInput>();
  const description = useWatch({ control, name: 'description' });
  const headingId = useId();
  const countId = useId();
  const descriptionErrorId = useId();
  const { id, label } = creationSections.overview;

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

      <FormField
        id="description"
        label="シナリオ概要"
        error={errors.description}
        errorId={descriptionErrorId}
      >
        <Textarea
          id="description"
          size="md"
          focusStyle="field"
          hasError={Boolean(errors.description)}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={
            errors.description?.message
              ? `${countId} ${descriptionErrorId}`
              : countId
          }
          {...register('description')}
          placeholder="例: 閉館後の図書館で目を覚ました探索者たち。出口の扉には、読めない題名の本が挟まっていた。"
          maxLength={SCENARIO_DESCRIPTION_MAX_LENGTH}
          rows={4}
        />
        <p id={countId} className={creationLayout.creationFieldCount}>
          {`${description?.length ?? 0} / ${SCENARIO_DESCRIPTION_MAX_LENGTH}`}
        </p>
      </FormField>

      <Controller
        name="tagIds"
        control={control}
        render={({ field }) => (
          <TagToggleField
            tags={tags}
            value={field.value ?? []}
            onChange={field.onChange}
            error={errors.tagIds?.root ?? errors.tagIds}
          />
        )}
      />
    </section>
  );
};
