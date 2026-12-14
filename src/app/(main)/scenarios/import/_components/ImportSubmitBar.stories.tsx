import { fn } from 'storybook/test';

import { mobile } from '../../new/_components/fixtures';
import { getMissingChoices } from '../importReview';
import { ImportSubmitBar } from './ImportSubmitBar';

import { HandoutTypes } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ImportSubmitBar',
  component: ImportSubmitBar,
  args: {
    missingChoices: getMissingChoices({}),
    isSubmitted: false,
    isSubmitting: false,
    onBack: fn(),
  },
} satisfies Meta<typeof ImportSubmitBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const MissingAfterSubmit: Story = {
  name: '登録を押したあとに必須項目が未選択',
  args: { isSubmitted: true },
};

export const Ready: Story = {
  name: '必須項目を選択済み',
  args: {
    missingChoices: getMissingChoices({
      scenarioSystemId: 'cthulhu',
      handoutType: HandoutTypes.NONE.value,
    }),
  },
};

export const Submitting: Story = {
  name: '登録中',
  args: { ...Ready.args, isSubmitted: true, isSubmitting: true },
};

export const Mobile: Story = { name: 'スマホ', globals: mobile };

export const MissingAfterSubmitMobile: Story = {
  ...MissingAfterSubmit,
  name: '登録を押したあとに必須項目が未選択（スマホ）',
  globals: mobile,
};
