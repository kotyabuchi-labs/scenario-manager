'use client';

import { useRef, useState, useTransition } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { isNil } from 'ramda';

import { uploadScenarioImage } from '../../uploadScenarioImage';
import { createScenarioAction } from '../actions';
import { BasicSection } from './BasicSection';
import { DistributionSection } from './DistributionSection';
import { OverviewSection } from './OverviewSection';
import { PlayConditionSection } from './PlayConditionSection';
import { ScenarioCreationSidebar } from './ScenarioCreationSidebar';
import { ScenarioListPreview } from './ScenarioListPreview';
import { ScenarioSubmitBar } from './ScenarioSubmitBar';
import {
  createScenarioDraft,
  getScenarioDraftNote,
  parseScenarioDraft,
  type ScenarioDraft,
  toFormInput,
} from './scenarioDraft';
import { scenarioFormSchema } from './schema';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { ScrollArea } from '@/components/elements/scroll-area';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useImageUpload } from '@/hooks/useImageUpload';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { isLoginExpired } from '@/lib/saveFailureMessage';

import type { ScenarioSystem, Tag } from '../../interface';
import type { ScenarioFormInput, ScenarioFormValues } from './schema';

const CREATE_OPERATION = 'scenario-create';
const DRAFT_NAME = 'scenario-create';

type ScenarioFormProps = {
  systems: ScenarioSystem[];
  tags: Tag[];
  defaultValues?: Partial<ScenarioFormInput>;
};

export const ScenarioForm = ({
  systems,
  tags,
  defaultValues,
}: ScenarioFormProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const [draft, setDraft] = useState<ScenarioDraft>();
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: DRAFT_NAME,
    parse: parseScenarioDraft,
    getNote: getScenarioDraftNote,
    onRestore: (restored) => setDraft(restored),
  });
  const scrollViewportRef = useRef<HTMLDivElement>(null);

  const formMethod = useForm<ScenarioFormInput, unknown, ScenarioFormValues>({
    resolver: zodResolver(scenarioFormSchema),
    // ハンドアウト形式は初期値を省略して未選択にする。
    defaultValues: {
      name: '',
      scenarioSystemId: '',
      author: '',
      description: '',
      minPlayer: undefined,
      maxPlayer: undefined,
      minPlaytime: undefined,
      maxPlaytime: undefined,
      scenarioImage: null,
      scenarioImageUrl: '',
      distributeUrl: '',
      tagIds: [],
      ...defaultValues,
    },
    // 戻す入力が見つかったら、フォームの中身を入れ替える
    ...(isNil(draft) ? {} : { values: toFormInput(draft) }),
  });
  const { control, handleSubmit, setValue, formState } = formMethod;
  const missingFields = useWatch({
    control,
    name: ['name', 'scenarioSystemId', 'handoutType'],
    compute: ([name, systemId, handoutType]) => {
      const fields: string[] = [];
      if (!name.trim()) fields.push('シナリオ名');
      if (!systemId) fields.push('ゲームシステム');
      if (isNil(handoutType)) fields.push('ハンドアウト形式');
      return fields;
    },
  });

  const { previewUrl, handleImageSelect, handleImageRemove, cleanupPreview } =
    useImageUpload({
      setImageValue: (file) =>
        setValue('scenarioImage', file, { shouldValidate: true }),
      clearImageUrl: () => setValue('scenarioImageUrl', ''),
    });

  const handleLoginExpired = (data: ScenarioFormValues) => {
    keepDraftForLogin(
      'シナリオを登録できませんでした',
      createScenarioDraft(data),
    );
  };

  const onSubmit = (data: ScenarioFormValues) => {
    clearOperation(CREATE_OPERATION);
    startTransition(async () => {
      let imageUrl = data.scenarioImageUrl;

      // 選択された画像があればアップロード
      if (!isNil(data.scenarioImage)) {
        const uploadResult = await uploadScenarioImage(data.scenarioImage);
        if (!uploadResult.success) {
          if (isLoginExpired(uploadResult.error)) {
            handleLoginExpired(data);
            return;
          }
          addMessage('danger', uploadResult.error.message, CREATE_OPERATION);
          return;
        }
        imageUrl = uploadResult.data;
      }

      const result = await createScenarioAction({
        ...data,
        scenarioImageUrl: imageUrl,
      });

      if (!result.success && isLoginExpired(result.error)) {
        handleLoginExpired(data);
      } else if (!result.success) {
        addMessage(
          'danger',
          result.error?.message ?? 'シナリオを登録できませんでした',
          CREATE_OPERATION,
        );
      } else {
        removeDraft();
        cleanupPreview();
        addMessage('success', 'シナリオを登録しました', CREATE_OPERATION);
        router.push(`/scenarios/${result.data.scenarioId}`);
      }
    });
  };

  return (
    <FormProvider {...formMethod}>
      <div className={creationLayout.creationShell}>
        <div className={creationLayout.creationGrid}>
          <ScenarioCreationSidebar
            scrollViewportRef={scrollViewportRef}
            isBasicComplete={missingFields.length === 0}
          />
          <div className={creationLayout.creationWorkspaceSurface}>
            <form
              className={creationLayout.creationWorkspace}
              aria-labelledby="create-scenario-title"
              onSubmit={handleSubmit(onSubmit)}
              noValidate
            >
              <ScrollArea
                className={creationLayout.creationScrollArea}
                viewportClassName={creationLayout.creationScrollViewport}
                viewportRef={scrollViewportRef}
                scrollbar="hidden"
              >
                <div className={creationLayout.creationSections}>
                  <BasicSection
                    systems={systems}
                    errors={formState.errors}
                    previewUrl={previewUrl}
                    onImageSelect={handleImageSelect}
                    onImageRemove={handleImageRemove}
                  />
                  <OverviewSection tags={tags} errors={formState.errors} />
                  <PlayConditionSection errors={formState.errors} />
                  <DistributionSection errors={formState.errors} />
                </div>
              </ScrollArea>
              <ScenarioSubmitBar
                missingFields={missingFields}
                isSubmitted={formState.isSubmitted}
                isSubmitting={isPending}
              />
              <ScenarioListPreview
                systems={systems}
                tags={tags}
                previewUrl={previewUrl}
              />
            </form>
          </div>
        </div>
      </div>
    </FormProvider>
  );
};
