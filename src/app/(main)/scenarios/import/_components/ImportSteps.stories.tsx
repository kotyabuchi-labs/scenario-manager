import { ImportSteps } from './ImportSteps';

import { creationLayout } from '@/components/blocks/CreationLayout';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ImportSteps',
  component: ImportSteps,
  args: { step: 'url' },
  decorators: [
    (Story) => (
      <div className={creationLayout.creationShell}>
        <div className={creationLayout.creationGrid}>
          <div className={creationLayout.creationSidebar}>
            <Story />
          </div>
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof ImportSteps>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Review: Story = {
  name: '確かめる',
  args: { step: 'review' },
};

export const Submitting: Story = {
  name: '登録中',
  args: { step: 'submitting' },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
