import { ImportSidebar } from './ImportSidebar';

import { creationLayout } from '@/components/blocks/CreationLayout';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ImportSidebar',
  component: ImportSidebar,
  parameters: { nextjs: { appDirectory: true } },
  args: { step: 'url' },
  decorators: [
    (Story) => (
      <div className={creationLayout.creationShell}>
        <div className={creationLayout.creationGrid}>
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof ImportSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
