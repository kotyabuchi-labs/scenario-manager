'use client';

import { useEffect, useRef, useState } from 'react';
import { isNil } from 'ramda';

import { parseScenarioUrlAction } from '../actions';
import { SCENARIO_PARSE_FAILED_MESSAGE } from '../parseFailedMessage';
import { IMPORT_REVIEW_STATUS_ID, ImportReviewForm } from './ImportReviewForm';
import { ImportSidebar } from './ImportSidebar';
import { steps } from './ImportSteps';
import * as styles from './styles';
import { IMPORT_URL_TITLE_ID, UrlInputStep } from './UrlInputStep';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { ScrollArea } from '@/components/elements/scroll-area';

import type { ParsedScenario } from '@/lib/scenario-fetcher';
import type { ScenarioSystem, Tag } from '../../interface';

type ImportPageContentProps = {
  systems: ScenarioSystem[];
  tags: Tag[];
  initialUrl: string | undefined;
};

export const ImportPageContent = ({
  systems,
  tags,
  initialUrl,
}: ImportPageContentProps) => {
  const [parsedData, setParsedData] = useState<ParsedScenario | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAutoParsing, setIsAutoParsing] = useState(false);
  const [autoParseError, setAutoParseError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // initialUrl がある場合、マウント時に自動解析を実行
  useEffect(() => {
    if (!initialUrl) return;

    const controller = new AbortController();

    const autoParse = async () => {
      setIsAutoParsing(true);
      setAutoParseError(null);

      try {
        const result = await parseScenarioUrlAction(initialUrl);
        if (controller.signal.aborted) return;
        if (result.success) setParsedData(result.data);
        else setAutoParseError(result.error.message);
      } catch {
        if (controller.signal.aborted) return;
        setAutoParseError(SCENARIO_PARSE_FAILED_MESSAGE);
      }
      setIsAutoParsing(false);
    };

    autoParse();

    return () => {
      controller.abort();
    };
  }, [initialUrl]);

  // 自動解析に失敗したら、描画されたエラーの帯へフォーカスを移す
  useEffect(() => {
    if (isNil(autoParseError)) return;
    errorRef.current?.focus();
  }, [autoParseError]);

  // 段階が変わったら、新しい段階の先頭へフォーカスを移す（前の段階の要素が消えて body に落ちるため）。
  // 最初の表示ではフォーカスを動かさない。
  const isReviewing = parsedData !== null;
  const previousIsReviewing = useRef(isReviewing);
  useEffect(() => {
    if (previousIsReviewing.current === isReviewing) return;
    previousIsReviewing.current = isReviewing;
    const targetId = isReviewing
      ? IMPORT_REVIEW_STATUS_ID
      : IMPORT_URL_TITLE_ID;
    document.getElementById(targetId)?.focus();
  }, [isReviewing]);

  const handleParsed = (data: ParsedScenario) => {
    setParsedData(data);
  };

  const handleBack = () => {
    setParsedData(null);
    setIsSubmitting(false);
    setAutoParseError(null);
  };

  const reviewStep = isSubmitting ? 'submitting' : 'review';
  const step = isReviewing ? reviewStep : 'url';
  const currentStepLabel = steps.find(({ id }) => id === step)?.label;

  return (
    <div className={creationLayout.creationShell}>
      <div className={creationLayout.creationGrid}>
        <ImportSidebar step={step} />
        <div className={creationLayout.creationWorkspaceSurface}>
          <div
            className={styles.importWorkspace_stepAnnouncement}
            aria-live="polite"
            aria-atomic="true"
          >
            手順：{currentStepLabel}
          </div>
          {parsedData ? (
            <ImportReviewForm
              parsed={parsedData}
              systems={systems}
              tags={tags}
              onBack={handleBack}
              onSubmittingChange={setIsSubmitting}
            />
          ) : (
            <ScrollArea
              className={styles.importWorkspace_scrollArea}
              scrollbar="hidden"
            >
              <div className={styles.importWorkspace_body}>
                <UrlInputStep
                  onParsed={handleParsed}
                  initialUrl={initialUrl}
                  isAutoParsing={isAutoParsing}
                  autoParseError={autoParseError}
                  errorRef={errorRef}
                />
              </div>
            </ScrollArea>
          )}
        </div>
      </div>
    </div>
  );
};
