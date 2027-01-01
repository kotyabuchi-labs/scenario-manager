'use client';

import { useRef, useState, useTransition } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { equals, isNil } from 'ramda';
import { ulid } from 'ulid';

import { updateScenarioAction } from '../../[id]/edit/actions';
import { invalidateScenarioLists } from '../../listQuery';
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
import { CREATE_FORM_TEXTS, EDIT_FORM_TEXTS } from './scenarioFormTexts';
import { scenarioFormSchema } from './schema';

import { creationLayout } from '@/components/blocks/CreationLayout';
import { ScrollArea } from '@/components/elements/scroll-area';
import { useFormDraft } from '@/hooks/useFormDraft';
import { useImageUpload } from '@/hooks/useImageUpload';
import { useSystemMessageActions } from '@/hooks/useSystemMessage';
import { confirmRepeatableSave, confirmSave } from '@/lib/confirmSave';
import { isLoginExpired } from '@/lib/saveFailureMessage';
import { sendNewRow } from '@/lib/sendNewRow';

import type { Route } from 'next';
import type { ScenarioSystem, Tag } from '../../interface';
import type { ScenarioDuplicate } from '../../scenarioSaveCheck';
import type { ScenarioFormInput, ScenarioFormValues } from './schema';

const DUPLICATE_ERROR = 'duplicate';

/** 送ったが、登録できたか分からないままのシナリオ */
type UnconfirmedScenario = {
  scenarioId: string;
  data: ScenarioFormValues;
  /** アップロード済みの画像。失敗の応答が届いたときは、サーバーが消しているので持たない */
  uploadedUrl: string | undefined;
};

/** 同じ入力か。ramda の equals は画像ファイルの中身を見分けないので、画像は同じ File かで比べる。 */
const isSameInput = (
  { scenarioImage: imageA, ...a }: ScenarioFormValues,
  { scenarioImage: imageB, ...b }: ScenarioFormValues,
) => imageA === imageB && equals(a, b);

type ScenarioFormProps = {
  systems: ScenarioSystem[];
  tags: Tag[];
  /** 編集するシナリオ。無ければ新しく登録する */
  scenarioId?: string;
  defaultValues?: Partial<ScenarioFormInput>;
};

export const ScenarioForm = ({
  systems,
  tags,
  scenarioId,
  defaultValues,
}: ScenarioFormProps) => {
  const isNew = isNil(scenarioId);
  const texts = isNew ? CREATE_FORM_TEXTS : EDIT_FORM_TEXTS;
  const exitHref = (isNew ? '/scenarios' : `/scenarios/${scenarioId}`) as Route;
  // 上部のメッセージと、残す入力の名前
  const operation = isNew ? 'scenario-create' : `scenario-edit:${scenarioId}`;
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();
  const [duplicate, setDuplicate] = useState<ScenarioDuplicate>();
  const { addMessage, clearOperation } = useSystemMessageActions();
  const [draft, setDraft] = useState<ScenarioDraft>();
  const { keepDraftForLogin, removeDraft } = useFormDraft({
    name: operation,
    parse: parseScenarioDraft,
    getNote: getScenarioDraftNote,
    onRestore: (restored) => setDraft(restored),
  });
  /** 送ったが、結果の分からないままの操作 */
  const unconfirmedKey = useRef<string | null>(null);
  const unconfirmedScenario = useRef<UnconfirmedScenario | null>(null);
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
    ...(isNil(draft)
      ? {}
      : { values: toFormInput(draft, defaultValues?.scenarioImageUrl ?? '') }),
  });
  const { control, handleSubmit, setError, setValue, formState } = formMethod;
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
    keepDraftForLogin(texts.loginExpired, createScenarioDraft(data));
  };

  /** 欄の値を変えると理由と一緒に消えるように、理由が出ている間だけ返す。 */
  const duplicateIdOf = (field: ScenarioDuplicate['field']) =>
    duplicate?.field === field &&
    formState.errors[field]?.type === DUPLICATE_ERROR
      ? duplicate.scenarioId
      : undefined;

  const onSubmit = (data: ScenarioFormValues) => {
    clearOperation(operation);
    startTransition(async () => {
      // 登録できたか分からないまま同じ入力で押し直されたら、同じ ID で送る
      const unconfirmed = unconfirmedScenario.current;
      const resent =
        !isNil(unconfirmed) && isSameInput(unconfirmed.data, data)
          ? unconfirmed
          : null;
      let imageUrl = resent?.uploadedUrl ?? data.scenarioImageUrl;

      // 選択された画像があればアップロード
      if (isNil(resent?.uploadedUrl) && !isNil(data.scenarioImage)) {
        const uploadResult = await uploadScenarioImage(data.scenarioImage);
        if (!uploadResult.success) {
          if (isLoginExpired(uploadResult.error)) {
            handleLoginExpired(data);
            return;
          }
          addMessage('danger', uploadResult.error.message, operation);
          return;
        }
        imageUrl = uploadResult.data;
      }

      const input = { ...data, scenarioImageUrl: imageUrl };
      const { id, result } = isNew
        ? await sendNewRow(resent?.scenarioId ?? ulid(), (newId) =>
            confirmSave(unconfirmedKey, newId, () =>
              createScenarioAction(newId, input),
            ),
          )
        : {
            id: scenarioId,
            result: await confirmRepeatableSave(() =>
              updateScenarioAction(scenarioId, {
                ...input,
                keepsImage:
                  isNil(data.scenarioImage) && !isNil(data.scenarioImageUrl),
              }),
            ),
          };
      unconfirmedScenario.current =
        unconfirmedKey.current === id
          ? {
              scenarioId: id,
              data,
              uploadedUrl: isNil(result) ? imageUrl : undefined,
            }
          : null;
      if (isNil(result)) {
        addMessage('danger', texts.unknownOutcome, operation);
        return;
      }

      if (!result.success && isLoginExpired(result.error)) {
        handleLoginExpired(data);
      } else if (!result.success && !isNil(result.error.duplicate)) {
        setDuplicate(result.error.duplicate);
        setError(
          result.error.duplicate.field,
          { type: DUPLICATE_ERROR, message: result.error.message },
          { shouldFocus: true },
        );
      } else if (!result.success) {
        addMessage('danger', result.error.message, operation);
      } else {
        removeDraft();
        cleanupPreview();
        void invalidateScenarioLists(queryClient);
        addMessage('success', texts.success, operation);
        router.push(`/scenarios/${id}`);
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
            texts={texts}
            backHref={exitHref}
          />
          <div className={creationLayout.creationWorkspaceSurface}>
            <form
              className={creationLayout.creationWorkspace}
              aria-labelledby="scenario-form-title"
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
                    duplicateScenarioId={duplicateIdOf('name')}
                  />
                  <OverviewSection tags={tags} errors={formState.errors} />
                  <PlayConditionSection errors={formState.errors} />
                  <DistributionSection
                    errors={formState.errors}
                    duplicateScenarioId={duplicateIdOf('distributeUrl')}
                  />
                </div>
              </ScrollArea>
              <ScenarioSubmitBar
                missingFields={missingFields}
                isSubmitted={formState.isSubmitted}
                isSubmitting={isPending}
                texts={texts}
                cancelHref={exitHref}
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
