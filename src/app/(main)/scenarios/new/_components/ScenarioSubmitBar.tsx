'use client';

import { useId } from 'react';
import { Check } from '@phosphor-icons/react/ssr';
import Link from 'next/link';

import { ScenarioTermsNote } from './ScenarioTermsNote';
import * as styles from './styles';

import { CreationSubmitNote } from '@/components/blocks/CreationLayout';
import { Button } from '@/components/elements/button/button';

import type { Route } from 'next';
import type { ScenarioFormTexts } from './scenarioFormTexts';

type ScenarioSubmitBarProps = {
  missingFields: string[];
  isSubmitted: boolean;
  isSubmitting: boolean;
  texts: Pick<
    ScenarioFormTexts,
    'submit' | 'submitting' | 'blocked' | 'termsLead'
  >;
  cancelHref: Route;
};

export const ScenarioSubmitBar = ({
  missingFields,
  isSubmitted,
  isSubmitting,
  texts,
  cancelHref,
}: ScenarioSubmitBarProps) => {
  const noteId = useId();
  const termsNoteId = useId();
  const hasMissingFields = missingFields.length > 0;

  return (
    <div className={styles.submitBar}>
      <CreationSubmitNote
        id={noteId}
        message={
          hasMissingFields
            ? `${missingFields.join('・')}を入力してください`
            : '必須項目はすべて入力済みです'
        }
        isInvalid={isSubmitted && hasMissingFields}
        warningPrefix={texts.blocked}
      />
      <ScenarioTermsNote id={termsNoteId} lead={texts.termsLead} />
      <Button asChild size="md" variant="ghost" status="secondary">
        <Link href={cancelHref}>キャンセル</Link>
      </Button>
      <Button
        type="submit"
        size="md"
        status="primary"
        aria-disabled={hasMissingFields || undefined}
        aria-describedby={`${noteId} ${termsNoteId}`}
        disabled={isSubmitting}
        loading={isSubmitting}
        loadingText={texts.submitting}
        prefix={<Check size={18} aria-hidden="true" />}
      >
        {texts.submit}
      </Button>
    </div>
  );
};
