import { FormProvider, useForm } from 'react-hook-form';
import { expect, fn } from 'storybook/test';

import { BasicSection } from './BasicSection';
import { coverImage, mobile, systems } from './fixtures';

import { HandoutTypes } from '@/db/enum';
import { useImageUpload } from '@/hooks/useImageUpload';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { ScenarioFormInput } from './schema';

type BasicSectionStoryProps = ComponentProps<typeof BasicSection> & {
  defaultValues?: Partial<ScenarioFormInput>;
};

const meta = {
  title: 'Pages/Scenarios/作成/Components/BasicSection',
  component: BasicSection,
  args: { systems, errors: {}, onImageSelect: fn(), onImageRemove: fn() },
  render: function Render({
    defaultValues,
    onImageSelect,
    onImageRemove,
    ...args
  }) {
    const form = useForm<ScenarioFormInput>({
      defaultValues: {
        name: '',
        scenarioSystemId: '',
        author: '',
        ...defaultValues,
      },
    });
    const { previewUrl, handleImageSelect, handleImageRemove } = useImageUpload(
      {
        setImageValue: (file) => form.setValue('scenarioImage', file),
        clearImageUrl: () => form.setValue('scenarioImageUrl', ''),
      },
    );

    return (
      <FormProvider {...form}>
        <BasicSection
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
} satisfies Meta<BasicSectionStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  name: '空',
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('textbox', { name: 'シナリオ名' }),
    ).toHaveValue('');
    await expect(canvas.getByRole('radio', { name: 'なし' })).not.toBeChecked();
  },
};

export const Filled: Story = {
  name: '入力済み',
  args: {
    defaultValues: {
      name: '深海より還る声',
      scenarioSystemId: 'coc',
      author: '潮見ルカ',
      handoutType: HandoutTypes.SECRET.value,
      scenarioImageUrl: coverImage,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('radio', { name: '秘匿' })).toBeChecked();
  },
};

export const WithErrors: Story = {
  name: 'エラー',
  args: {
    errors: {
      name: { type: 'required', message: 'シナリオ名は必須です' },
      scenarioSystemId: {
        type: 'required',
        message: 'システムを選択してください',
      },
      handoutType: {
        type: 'required',
        message: 'ハンドアウト形式を選択してください',
      },
    },
  },
};

export const EmptyMobile: Story = {
  ...Empty,
  name: '空（スマホ）',
  globals: mobile,
};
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
