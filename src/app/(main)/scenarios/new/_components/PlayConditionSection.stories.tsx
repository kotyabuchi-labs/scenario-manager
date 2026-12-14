import { FormProvider, useForm } from 'react-hook-form';
import { expect } from 'storybook/test';

import { mobile } from './fixtures';
import { PlayConditionSection } from './PlayConditionSection';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { ScenarioFormInput } from './schema';

type PlayConditionSectionStoryProps = ComponentProps<
  typeof PlayConditionSection
> & {
  defaultValues?: Partial<ScenarioFormInput>;
};

const meta = {
  title: 'Pages/Scenarios/作成/Components/PlayConditionSection',
  component: PlayConditionSection,
  args: { errors: {} },
  render: function Render({ defaultValues, ...args }) {
    const form = useForm<ScenarioFormInput>({
      defaultValues: defaultValues ?? {},
    });

    return (
      <FormProvider {...form}>
        <PlayConditionSection {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<PlayConditionSectionStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  name: '空',
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('spinbutton', { name: '最小プレイ人数' }),
    ).toHaveValue('');
  },
};

export const Filled: Story = {
  name: '入力済み',
  args: {
    defaultValues: {
      minPlayer: 2,
      maxPlayer: 3,
      minPlaytime: 240,
      maxPlaytime: 300,
    },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('spinbutton', { name: '最小プレイ時間（時間）' }),
    ).toHaveValue('4');
  },
};

export const WithErrors: Story = {
  name: 'エラー',
  args: {
    defaultValues: {
      minPlayer: 4,
      maxPlayer: 2,
      minPlaytime: 300,
      maxPlaytime: 240,
    },
    errors: {
      minPlayer: {
        type: 'custom',
        message: '最小プレイ人数は最大プレイ人数以下にしてください',
      },
      minPlaytime: {
        type: 'custom',
        message: '最小プレイ時間は最大プレイ時間以下にしてください',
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
