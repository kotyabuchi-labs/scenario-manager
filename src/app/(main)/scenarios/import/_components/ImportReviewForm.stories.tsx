import { fn } from 'storybook/test';

import { mobile, systems, tags } from '../../new/_components/fixtures';
import { boothParsed, taltoParsed } from '../__fixtures__/parsedScenario';
import { ImportReviewForm } from './ImportReviewForm';

import { creationLayout } from '@/components/blocks/CreationLayout';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ImportReviewForm',
  component: ImportReviewForm,
  parameters: { layout: 'fullscreen', nextjs: { appDirectory: true } },
  args: { parsed: boothParsed, systems, tags, onBack: fn() },
  decorators: [
    (Story) => (
      <div className={creationLayout.creationShell}>
        <div className={creationLayout.creationWorkspaceSurface}>
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof ImportReviewForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Booth: Story = { name: 'BOOTHで4項目を読み込み' };

export const Talto: Story = {
  name: 'TALTOで人数だけ読み込み',
  args: { parsed: taltoParsed },
};

export const BoothMobile: Story = {
  ...Booth,
  name: 'BOOTHで4項目を読み込み（スマホ）',
  globals: mobile,
};

export const TaltoMobile: Story = {
  ...Talto,
  name: 'TALTOで人数だけ読み込み（スマホ）',
  globals: mobile,
};
