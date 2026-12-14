import { FormProvider, useForm } from 'react-hook-form';
import { expect } from 'storybook/test';

import { coverImage, mobile, systems, tags } from './fixtures';
import { ScenarioListPreview } from './ScenarioListPreview';
import { previewStoryFrame } from './styles';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { FieldErrors } from 'react-hook-form';
import type { ScenarioFormInput } from './schema';

type ScenarioListPreviewStoryProps = ComponentProps<
  typeof ScenarioListPreview
> & {
  defaultValues?: Partial<ScenarioFormInput>;
  errors?: FieldErrors<ScenarioFormInput>;
};

const meta = {
  title: 'Pages/Scenarios/作成/Components/ScenarioListPreview',
  component: ScenarioListPreview,
  args: { systems, tags },
  render: function Render({ defaultValues, errors, ...args }) {
    const form = useForm<ScenarioFormInput>({
      defaultValues: {
        name: '',
        scenarioSystemId: '',
        tagIds: [],
        ...defaultValues,
      },
      ...(errors && { errors }),
    });

    return (
      <FormProvider {...form}>
        <div className={previewStoryFrame}>
          <ScenarioListPreview {...args} />
        </div>
      </FormProvider>
    );
  },
} satisfies Meta<ScenarioListPreviewStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  name: '空',
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: 'シナリオ名' }),
    ).toBeVisible();
    await expect(canvas.getByText('ゲームシステム')).toBeVisible();
  },
};

export const Filled: Story = {
  name: '入力済み',
  args: {
    defaultValues: {
      name: '深海より還る声',
      scenarioSystemId: 'coc',
      minPlayer: 2,
      maxPlayer: 3,
      minPlaytime: 240,
      maxPlaytime: 300,
      tagIds: ['mystery', 'modern'],
      scenarioImageUrl: coverImage,
    },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: '深海より還る声' }),
    ).toBeVisible();
    await expect(canvas.getByText('4〜5時間')).toBeVisible();
  },
};

export const WithErrors: Story = {
  name: 'エラー時の表示',
  args: {
    defaultValues: { scenarioSystemId: 'coc', tagIds: ['mystery'] },
    errors: { name: { type: 'required', message: 'シナリオ名は必須です' } },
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
  name: 'エラー時の表示（スマホ）',
  globals: mobile,
};
