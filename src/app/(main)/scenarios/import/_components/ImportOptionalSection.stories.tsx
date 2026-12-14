import { FormProvider, useForm } from 'react-hook-form';
import { fn } from 'storybook/test';

import { coverImage, mobile, tags } from '../../new/_components/fixtures';
import { emptyParsed } from '../__fixtures__/parsedScenario';
import { toImportDefaults } from '../importReview';
import { ImportOptionalSection } from './ImportOptionalSection';

import { useImageUpload } from '@/hooks/useImageUpload';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { ImportFormInput } from './schema';

type ImportOptionalSectionStoryProps = ComponentProps<
  typeof ImportOptionalSection
> & {
  defaultValues?: Partial<ImportFormInput>;
};

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ImportOptionalSection',
  component: ImportOptionalSection,
  args: { tags, errors: {}, onImageSelect: fn(), onImageRemove: fn() },
  render: function Render({
    defaultValues,
    onImageSelect,
    onImageRemove,
    ...args
  }) {
    const form = useForm<ImportFormInput>({
      defaultValues: { ...toImportDefaults(emptyParsed), ...defaultValues },
    });
    const { previewUrl, handleImageSelect, handleImageRemove } = useImageUpload(
      {
        setImageValue: (file) => form.setValue('scenarioImage', file),
        clearImageUrl: () => form.setValue('scenarioImageUrl', ''),
      },
    );

    return (
      <FormProvider {...form}>
        <ImportOptionalSection
          {...args}
          previewUrl={previewUrl}
          onImageSelect={(details) => {
            onImageSelect(details);
            void handleImageSelect(details);
          }}
          onImageRemove={() => {
            onImageRemove();
            handleImageRemove();
          }}
        />
      </FormProvider>
    );
  },
} satisfies Meta<ImportOptionalSectionStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { name: '空' };

export const Filled: Story = {
  name: '入力済み',
  args: {
    defaultValues: {
      description: '霧に覆われた港町。明かりが消えた灯台へ調査に向かう。',
      scenarioImageUrl: coverImage,
      tagIds: ['mystery'],
    },
  },
};

export const WithErrors: Story = {
  name: 'エラー',
  args: {
    errors: {
      description: {
        type: 'too_big',
        message: '概要は2000文字以内で入力してください',
      },
      scenarioImage: {
        type: 'custom',
        message: '画像サイズは5MB以下にしてください',
      },
    },
  },
};

export const Mobile: Story = { ...Empty, name: 'スマホ', globals: mobile };
export const FilledMobile: Story = {
  ...Filled,
  name: '入力済み（スマホ）',
  globals: mobile,
};
export const ErrorsMobile: Story = {
  ...WithErrors,
  name: 'エラー（スマホ）',
  globals: mobile,
};
