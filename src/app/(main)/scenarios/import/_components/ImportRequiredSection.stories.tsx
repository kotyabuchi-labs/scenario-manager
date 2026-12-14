import { FormProvider, useForm } from 'react-hook-form';

import { mobile, systems } from '../../new/_components/fixtures';
import { emptyParsed } from '../__fixtures__/parsedScenario';
import { toImportDefaults } from '../importReview';
import { ImportRequiredSection } from './ImportRequiredSection';

import { HandoutTypes } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { ImportFormInput } from './schema';

type ImportRequiredSectionStoryProps = ComponentProps<
  typeof ImportRequiredSection
> & {
  defaultValues?: Partial<ImportFormInput>;
};

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ImportRequiredSection',
  component: ImportRequiredSection,
  args: { systems, errors: {} },
  render: function Render({ defaultValues, ...args }) {
    const form = useForm<ImportFormInput>({
      defaultValues: { ...toImportDefaults(emptyParsed), ...defaultValues },
    });

    return (
      <FormProvider {...form}>
        <ImportRequiredSection {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<ImportRequiredSectionStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { name: '空' };

export const Selected: Story = {
  name: '選択済み',
  args: {
    defaultValues: {
      scenarioSystemId: 'coc',
      handoutType: HandoutTypes.SECRET.value,
    },
  },
};

export const WithErrors: Story = {
  name: 'エラー',
  args: {
    errors: {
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

export const Mobile: Story = { ...Empty, name: 'スマホ', globals: mobile };
export const SelectedMobile: Story = {
  ...Selected,
  name: '選択済み（スマホ）',
  globals: mobile,
};
export const ErrorsMobile: Story = {
  ...WithErrors,
  name: 'エラー（スマホ）',
  globals: mobile,
};
