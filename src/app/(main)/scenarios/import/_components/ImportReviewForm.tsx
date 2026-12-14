'use client';

import { useEffect, useTransition } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { createImportedScenarioAction } from '../actions';
import {
  countReadItems,
  getMissingChoices,
  toImportDefaults,
} from '../importReview';
import { ImportOptionalSection } from './ImportOptionalSection';
import { ImportReadSection } from './ImportReadSection';
import { ImportRequiredSection } from './ImportRequiredSection';
import { ImportSourceAside } from './ImportSourceAside';
import { ImportSubmitBar } from './ImportSubmitBar';
import { importFormSchema } from './schema';
import * as styles from './styles';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { ScrollArea } from '@/components/elements/scroll-area';
import { useImageUpload } from '@/hooks/useImageUpload';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';

import type { ParsedScenario } from '@/lib/scenario-fetcher/types';
import type { ScenarioSystem, Tag } from '../../interface';
import type { ImportFormInput, ImportFormValues } from './schema';

/** 確かめる段階に移ったときにフォーカスを移す先 */
export const IMPORT_REVIEW_STATUS_ID = 'import-review-status';

type ImportReviewFormProps = {
  parsed: ParsedScenario;
  systems: readonly Pick<ScenarioSystem, 'systemId' | 'name'>[];
  tags: readonly Pick<Tag, 'tagId' | 'name'>[];
  onBack: () => void;
  onSubmittingChange?: (isSubmitting: boolean) => void;
};

export const ImportReviewForm = ({
  parsed,
  systems,
  tags,
  onBack,
  onSubmittingChange,
}: ImportReviewFormProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { addMessage } = useSystemMessageActions();

  useEffect(() => {
    onSubmittingChange?.(isPending);
  }, [isPending, onSubmittingChange]);

  const formMethod = useForm<ImportFormInput, unknown, ImportFormValues>({
    resolver: zodResolver(importFormSchema),
    defaultValues: toImportDefaults(parsed),
  });
  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitted },
  } = formMethod;
  const missingChoices = useWatch({
    control,
    name: ['scenarioSystemId', 'handoutType'],
    compute: ([scenarioSystemId, handoutType]) =>
      getMissingChoices({ scenarioSystemId, handoutType }),
  });
  const readCount = countReadItems(parsed);
  const missingCount = missingChoices.labels.length;

  const { previewUrl, handleImageSelect, handleImageRemove, cleanupPreview } =
    useImageUpload({
      setImageValue: (file) =>
        setValue('scenarioImage', file, { shouldValidate: true }),
      clearImageUrl: () => setValue('scenarioImageUrl', ''),
    });

  const onSubmit = (data: ImportFormValues) => {
    startTransition(async () => {
      let imageUrl = data.scenarioImageUrl;

      if (!isNil(data.scenarioImage)) {
        try {
          const formData = new FormData();
          formData.append('file', data.scenarioImage);
          const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData,
          });
          const uploadResult = (await response.json()) as {
            url?: string;
            error?: string;
          };
          if (!response.ok) {
            addMessage(
              'danger',
              uploadResult.error ?? '画像のアップロードに失敗しました',
            );
            return;
          }
          imageUrl = uploadResult.url ?? '';
        } catch {
          addMessage('danger', '画像のアップロードに失敗しました');
          return;
        }
      }

      const result = await createImportedScenarioAction({
        ...data,
        scenarioImageUrl: imageUrl,
      });

      if (!result.success) {
        addMessage('danger', result.error?.message ?? '登録に失敗しました');
      } else {
        cleanupPreview();
        addMessage('success', 'シナリオを登録しました');
        router.push(`/scenarios/${result.data.scenarioId}`);
      }
    });
  };

  return (
    <FormProvider {...formMethod}>
      <form
        className={creationLayout.creationWorkspace}
        aria-label="読み込んだ内容を確かめる"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <ScrollArea
          className={creationLayout.creationScrollArea}
          viewportClassName={creationLayout.creationScrollViewport}
          scrollbar="hidden"
        >
          <div className={creationLayout.creationSections}>
            <output
              id={IMPORT_REVIEW_STATUS_ID}
              tabIndex={-1}
              className={styles.reviewForm_status}
            >
              <strong>{readCount}項目を読み込みました。</strong>
              {missingCount > 0 ? (
                <span>残りの{missingCount}項目を選ぶと登録できます。</span>
              ) : null}
            </output>
            <ImportRequiredSection systems={systems} errors={errors} />
            <ImportReadSection parsed={parsed} errors={errors} />
            <ImportOptionalSection
              tags={tags}
              errors={errors}
              previewUrl={previewUrl}
              onImageSelect={handleImageSelect}
              onImageRemove={handleImageRemove}
            />
          </div>
        </ScrollArea>
        <ImportSourceAside parsed={parsed} />
        <ImportSubmitBar
          missingChoices={missingChoices}
          isSubmitted={isSubmitted}
          isSubmitting={isPending}
          onBack={onBack}
        />
      </form>
    </FormProvider>
  );
};
