import { FormProvider, useForm } from 'react-hook-form';

import { mobile } from '../../new/_components/fixtures';
import {
  boothParsed,
  emptyParsed,
  taltoParsed,
} from '../__fixtures__/parsedScenario';
import { toImportDefaults } from '../importReview';
import { ImportReadSection } from './ImportReadSection';

import type { Meta, StoryObj } from '@storybook/react';
import type { ComponentProps } from 'react';
import type { ImportFormInput } from './schema';

type ImportReadSectionStoryProps = ComponentProps<typeof ImportReadSection> & {
  defaultValues?: Partial<ImportFormInput>;
};

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ImportReadSection',
  component: ImportReadSection,
  args: { parsed: emptyParsed, errors: {} },
  render: function Render({ defaultValues, ...args }) {
    const form = useForm<ImportFormInput>({
      defaultValues: { ...toImportDefaults(args.parsed), ...defaultValues },
    });

    return (
      <FormProvider {...form}>
        <ImportReadSection {...args} />
      </FormProvider>
    );
  },
} satisfies Meta<ImportReadSectionStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { name: '空' };

export const Loaded: Story = {
  name: '読み込み済み',
  args: { parsed: boothParsed },
};

export const PartiallyLoaded: Story = {
  name: '人数だけ読み込み済み',
  args: { parsed: taltoParsed },
};

export const Edited: Story = {
  name: '直した',
  args: {
    parsed: boothParsed,
    defaultValues: { name: '灯台の向こうの霧', maxPlaytime: 300 },
  },
};

export const WithErrors: Story = {
  name: 'エラー',
  args: {
    parsed: boothParsed,
    defaultValues: { name: '', minPlayer: 5 },
    errors: {
      name: { type: 'required', message: 'シナリオ名は必須です' },
      minPlayer: {
        type: 'custom',
        message: '最小プレイ人数は最大プレイ人数以下にしてください',
      },
    },
  },
};

export const Mobile: Story = { ...Empty, name: 'スマホ', globals: mobile };
export const LoadedMobile: Story = {
  ...Loaded,
  name: '読み込み済み（スマホ）',
  globals: mobile,
};
export const PartiallyLoadedMobile: Story = {
  ...PartiallyLoaded,
  name: '人数だけ読み込み済み（スマホ）',
  globals: mobile,
};
export const EditedMobile: Story = {
  ...Edited,
  name: '直した（スマホ）',
  globals: mobile,
};
export const ErrorsMobile: Story = {
  ...WithErrors,
  name: 'エラー（スマホ）',
  globals: mobile,
};
