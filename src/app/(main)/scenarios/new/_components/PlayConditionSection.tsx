'use client';

import { useId } from 'react';
import { Controller, useFormContext } from 'react-hook-form';

import { PlayRangeField } from '../../_components/ScenarioFormFields/PlayRangeField';
import { creationSections } from '../creationSections';
import { parseOptionalNumber } from './schema';
import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';

import type { FieldErrors } from 'react-hook-form';
import type { ScenarioFormInput } from './schema';

type PlayConditionSectionProps = {
  errors: FieldErrors<ScenarioFormInput>;
};

export const PlayConditionSection = ({ errors }: PlayConditionSectionProps) => {
  const { control } = useFormContext<ScenarioFormInput>();
  const headingId = useId();
  const { id, label } = creationSections.play;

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

      <div className={styles.playConditions}>
        <Controller
          name="minPlayer"
          control={control}
          render={({ field: min }) => (
            <Controller
              name="maxPlayer"
              control={control}
              render={({ field: max }) => (
                <PlayRangeField
                  label="プレイ人数"
                  unit="人"
                  minValue={parseOptionalNumber(min.value)}
                  maxValue={parseOptionalNumber(max.value)}
                  onMinChange={(value) => min.onChange(value ?? '')}
                  onMaxChange={(value) => max.onChange(value ?? '')}
                  minError={errors.minPlayer}
                  maxError={errors.maxPlayer}
                />
              )}
            />
          )}
        />
        <Controller
          name="minPlaytime"
          control={control}
          render={({ field: min }) => (
            <Controller
              name="maxPlaytime"
              control={control}
              render={({ field: max }) => (
                <PlayRangeField
                  label="プレイ時間"
                  unit="時間"
                  minValue={parseOptionalNumber(min.value)}
                  maxValue={parseOptionalNumber(max.value)}
                  onMinChange={(value) => min.onChange(value ?? '')}
                  onMaxChange={(value) => max.onChange(value ?? '')}
                  minError={errors.minPlaytime}
                  maxError={errors.maxPlaytime}
                />
              )}
            />
          )}
        />
      </div>
    </section>
  );
};
