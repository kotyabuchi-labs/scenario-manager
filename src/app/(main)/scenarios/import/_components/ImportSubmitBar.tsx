'use client';

import { useId } from 'react';
import { Check } from '@phosphor-icons/react/ssr';

import {
  CreationSubmitNote,
  creationLayout,
} from '@/components/blocks/CreationLayout';
import { Button } from '@/components/elements/button/button';

import type { getMissingChoices } from '../importReview';

type ImportSubmitBarProps = {
  missingChoices: ReturnType<typeof getMissingChoices>;
  isSubmitted: boolean;
  isSubmitting: boolean;
  onBack: () => void;
};

export const ImportSubmitBar = ({
  missingChoices,
  isSubmitted,
  isSubmitting,
  onBack,
}: ImportSubmitBarProps) => {
  const noteId = useId();
  const hasMissingChoices = missingChoices.labels.length > 0;

  return (
    <div className={creationLayout.creationSubmitBar}>
      <Button
        type="button"
        size="md"
        variant="ghost"
        status="secondary"
        disabled={isSubmitting}
        onClick={onBack}
      >
        URLを入れ直す
      </Button>
      <CreationSubmitNote
        id={noteId}
        message={missingChoices.message}
        isInvalid={isSubmitted && hasMissingChoices}
      />
      <Button
        type="submit"
        size="md"
        status="primary"
        aria-disabled={hasMissingChoices || undefined}
        aria-describedby={noteId}
        disabled={isSubmitting}
        loading={isSubmitting}
        loadingText="登録中..."
        prefix={<Check size={18} aria-hidden="true" />}
      >
        この内容で登録
      </Button>
    </div>
  );
};
