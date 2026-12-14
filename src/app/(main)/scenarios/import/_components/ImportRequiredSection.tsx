'use client';

import { useId } from 'react';
import { Controller, useFormContext } from 'react-hook-form';

import { HandoutTypeField } from '../../_components/ScenarioFormFields/HandoutTypeField';
import * as styles from './styles';

import * as creationLayout from '@/components/blocks/CreationLayout/styles';
import { Badge } from '@/components/elements/badge';
import { FormField } from '@/components/elements/form-field';
import { Select } from '@/components/elements/select';

import type { FieldErrors } from 'react-hook-form';
import type { ScenarioSystem } from '../../interface';
import type { ImportFormInput } from './schema';

type ImportRequiredSectionProps = {
  systems: readonly Pick<ScenarioSystem, 'systemId' | 'name'>[];
  errors: FieldErrors<ImportFormInput>;
};

export const ImportRequiredSection = ({
  systems,
  errors,
}: ImportRequiredSectionProps) => {
  const { control } = useFormContext<ImportFormInput>();
  const headingId = useId();
  const systemErrorId = useId();
  const systemItems = systems.map(({ systemId, name }) => ({
    label: name,
    value: systemId,
  }));

  return (
    <section
      aria-labelledby={headingId}
      className={creationLayout.creationSection}
    >
      <div className={styles.reviewSection_headingRow}>
        <h2 id={headingId} className={creationLayout.creationSectionHeading}>
          自分で選ぶ項目
        </h2>
        <Badge variant="recruiting" size="sm">
          必須
        </Badge>
      </div>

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
                errors.scenarioSystemId?.message ? systemErrorId : undefined
              }
              required
              invalid={Boolean(errors.scenarioSystemId)}
              size="lg"
              focusStyle="field"
              items={systemItems}
              value={field.value ? [field.value] : []}
              onValueChange={({ value }) => field.onChange(value[0] ?? '')}
              onBlur={field.onBlur}
            />
          )}
        />
      </FormField>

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
