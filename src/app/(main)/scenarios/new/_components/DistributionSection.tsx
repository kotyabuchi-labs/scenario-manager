'use client';

import { useEffect, useId, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Info, LinkIcon } from '@phosphor-icons/react/ssr';
import Link from 'next/link';
import { isNil } from 'ramda';

import { creationSections } from '../creationSections';
import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { Button } from '@/components/elements/button/button';
import { FormField } from '@/components/elements/form-field';
import { Input } from '@/components/elements/input';
import { isImportableUrl } from '@/lib/scenario-fetcher/url-validator';

import type { FieldErrors } from 'react-hook-form';
import type { ScenarioFormInput } from './schema';

const IMPORT_DEBOUNCE_MS = 300;

type DistributionSectionProps = {
  errors: FieldErrors<ScenarioFormInput>;
};

export const DistributionSection = ({ errors }: DistributionSectionProps) => {
  const { register, control } = useFormContext<ScenarioFormInput>();
  const distributeUrl = useWatch({ control, name: 'distributeUrl' }) ?? '';
  const headingId = useId();
  const urlErrorId = useId();
  const { id, label } = creationSections.distribute;
  const [importUrl, setImportUrl] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setImportUrl(isImportableUrl(distributeUrl) ? distributeUrl : null);
    }, IMPORT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [distributeUrl]);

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

      <div>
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

        <div aria-live="polite" className={styles.distributionLiveRegion}>
          {!isNil(importUrl) && (
            <aside role="note" className={creationLayout.creationHint}>
              <div className={styles.distributionHintContent}>
                <Info
                  size={18}
                  weight="fill"
                  aria-hidden="true"
                  className={styles.distributionHintIcon}
                />
                <p className={creationLayout.creationHintDescription}>
                  この配布ページからシナリオ情報を読み込めます。
                </p>
              </div>
              <Button
                variant="outline"
                status="secondary"
                className={styles.distributionHintLink}
                asChild
              >
                <Link
                  href={`/scenarios/import?url=${encodeURIComponent(importUrl)}`}
                >
                  URLから読み込む
                </Link>
              </Button>
            </aside>
          )}
        </div>
      </div>
    </section>
  );
};
