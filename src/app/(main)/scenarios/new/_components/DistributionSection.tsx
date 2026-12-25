'use client';

import { useId } from 'react';
import { useFormContext } from 'react-hook-form';
import { LinkIcon } from '@phosphor-icons/react/ssr';
import { isNil } from 'ramda';

import { creationSections } from '../creationSections';
import { DuplicateScenarioLink } from './DuplicateScenarioLink';
import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';

import type { FieldErrors } from 'react-hook-form';
import type { ScenarioFormInput } from './schema';

type DistributionSectionProps = {
  errors: FieldErrors<ScenarioFormInput>;
  /** 配布URLが重なったシナリオ */
  duplicateScenarioId?: string | undefined;
};

export const DistributionSection = ({
  errors,
  duplicateScenarioId,
}: DistributionSectionProps) => {
  const { register } = useFormContext<ScenarioFormInput>();
  const headingId = useId();
  const urlErrorId = useId();
  const { id, label } = creationSections.distribute;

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

      <div className={styles.fieldWithDuplicate}>
        <FormField
          id="distributeUrl"
          label="配布URL"
          error={errors.distributeUrl}
          errorId={urlErrorId}
        >
          <Input
            id="distributeUrl"
            type="url"
            size="form"
            focusStyle="field"
            aria-invalid={Boolean(errors.distributeUrl)}
            aria-describedby={
              errors.distributeUrl?.message ? urlErrorId : undefined
            }
            {...register('distributeUrl')}
            placeholder="https://..."
            prefix={<LinkIcon size={18} aria-hidden="true" />}
          />
        </FormField>
        {isNil(duplicateScenarioId) ? null : (
          <DuplicateScenarioLink scenarioId={duplicateScenarioId} />
        )}
      </div>
    </section>
  );
};
