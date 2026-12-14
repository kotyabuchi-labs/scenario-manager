import { FormProvider, useForm } from 'react-hook-form';
import { expect } from 'storybook/test';

import { DistributionSection } from './DistributionSection';
import { mobile } from './fixtures';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { ScenarioFormInput } from './schema';

type DistributionSectionStoryProps = ComponentProps<
  typeof DistributionSection
> & {
  defaultValues?: Partial<ScenarioFormInput>;
};

const meta = {
  title: 'Pages/Scenarios/作成/Components/DistributionSection',
  component: DistributionSection,
  args: { errors: {} },
  render: function Render({ defaultValues, ...args }) {
    const form = useForm<ScenarioFormInput>({
      defaultValues: { distributeUrl: '', ...defaultValues },
    });

    return (
      <FormProvider {...form}>
        <DistributionSection {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<DistributionSectionStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  name: '空',
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('textbox', { name: '配布URL' })).toHaveValue(
      '',
    );
  },
};

export const Filled: Story = {
  name: '入力済み',
  args: { defaultValues: { distributeUrl: 'https://booth.pm/ja/items/12345' } },
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('link', { name: 'URLから読み込む' }),
    ).toBeVisible();
  },
};

export const WithErrors: Story = {
  name: 'エラー',
  args: {
    defaultValues: { distributeUrl: '無効なURL' },
    errors: {
      distributeUrl: {
        type: 'invalid_format',
        message: '配布URLは有効なURL形式で入力してください',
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
