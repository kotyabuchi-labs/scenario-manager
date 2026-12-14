'use client';

import { useId } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { Info } from '@phosphor-icons/react/ssr';

import { ScenarioThumbnailField } from '../../_components/ScenarioFormFields/ScenarioThumbnailField';
import { TagToggleField } from '../../_components/ScenarioFormFields/TagToggleField';
import { SCENARIO_DESCRIPTION_MAX_LENGTH } from '../../new/_components/schema';
import * as styles from './styles';

import * as creationLayout from '@/components/blocks/CreationLayout/styles';
import { FormField } from '@/components/elements/form-field';
import { Textarea } from '@/components/elements/textarea';

import type { FieldErrors } from 'react-hook-form';
import type { FileUploadFileAcceptDetails } from '@/components/elements/file-upload';
import type { Tag } from '../../interface';
import type { ImportFormInput } from './schema';

type ImportOptionalSectionProps = {
  tags: readonly Pick<Tag, 'tagId' | 'name'>[];
  errors: FieldErrors<ImportFormInput>;
  previewUrl?: string | null;
  onImageSelect: (details: FileUploadFileAcceptDetails) => void;
  onImageRemove: () => void;
};

export const ImportOptionalSection = ({
  tags,
  errors,
  previewUrl,
  onImageSelect,
  onImageRemove,
}: ImportOptionalSectionProps) => {
  const { register, control } = useFormContext<ImportFormInput>();
  const [description, imageUrl] = useWatch({
    control,
    name: ['description', 'scenarioImageUrl'],
  });
  const headingId = useId();
  const countId = useId();
  const descriptionErrorId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={creationLayout.creationSection}
    >
      <h2 id={headingId} className={creationLayout.creationSectionHeading}>
        自分で書く項目（任意）
      </h2>

      <ScenarioThumbnailField
        value={previewUrl || imageUrl || null}
        onChange={onImageSelect}
        onRemove={onImageRemove}
        error={errors.scenarioImage ?? errors.scenarioImageUrl}
      />

      <FormField
        id="description"
        label="シナリオ概要"
        error={errors.description}
        errorId={descriptionErrorId}
      >
        <Textarea
          id="description"
          size="md"
          focusStyle="field"
          hasError={Boolean(errors.description)}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={
            errors.description?.message
              ? `${countId} ${descriptionErrorId}`
              : countId
          }
          {...register('description')}
          placeholder="シナリオのあらすじや導入を記入してください。"
          maxLength={SCENARIO_DESCRIPTION_MAX_LENGTH}
          rows={4}
        />
        <p id={countId} className={creationLayout.creationFieldCount}>
          {`${description?.length ?? 0} / ${SCENARIO_DESCRIPTION_MAX_LENGTH}`}
        </p>
      </FormField>

      <Controller
        name="tagIds"
        control={control}
        render={({ field }) => (
          <TagToggleField
            tags={tags}
            value={field.value ?? []}
            onChange={field.onChange}
            error={errors.tagIds?.root ?? errors.tagIds}
          />
        )}
      />

      <p className={styles.optionalSection_notice}>
        <Info
          size={16}
          aria-hidden="true"
          className={styles.optionalSection_noticeIcon}
        />
        <span>
          タイトル・作者名・プレイ人数・時間は事実情報として自動取得しています。概要文や画像は著作権保護のため手動入力としています。掲載内容に問題がある場合はお知らせください。
        </span>
      </p>
    </section>
  );
};
