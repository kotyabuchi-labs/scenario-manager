import { FormProvider, useForm } from 'react-hook-form';
import { expect } from 'storybook/test';

import { mobile, tags } from './fixtures';
import { OverviewSection } from './OverviewSection';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { ScenarioFormInput } from './schema';

type OverviewSectionStoryProps = ComponentProps<typeof OverviewSection> & {
  defaultValues?: Partial<ScenarioFormInput>;
};

const meta = {
  title: 'Pages/Scenarios/作成/Components/OverviewSection',
  component: OverviewSection,
  args: { tags, errors: {} },
  render: function Render({ defaultValues, ...args }) {
    const form = useForm<ScenarioFormInput>({
      defaultValues: { description: '', tagIds: [], ...defaultValues },
    });

    return (
      <FormProvider {...form}>
        <OverviewSection {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<OverviewSectionStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  name: '空',
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('textbox', { name: 'シナリオ概要' }),
    ).toHaveAccessibleDescription('0 / 2000');
  },
};

export const Filled: Story = {
  name: '入力済み',
  args: {
    defaultValues: {
      description:
        '嵐の夜、海辺の町に打ち上げられた古いラジオ。そこから流れるのは、十年前に沈んだ観測船の乗組員の声だった。',
      tagIds: ['mystery', 'modern'],
    },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: 'ミステリー' }),
    ).toHaveAttribute('aria-pressed', 'true');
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
