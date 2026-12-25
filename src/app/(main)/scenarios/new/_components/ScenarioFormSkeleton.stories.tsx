import { PageStoryFrame } from '../../../../../../.storybook/components/PageStoryFrame';
import { ScenarioFormSkeleton } from './ScenarioFormSkeleton';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/共通/Components/ScenarioFormSkeleton',
  component: ScenarioFormSkeleton,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/scenarios/new' } },
  },
  args: { label: '読み込み中' },
  decorators: [
    (Story) => (
      <PageStoryFrame>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ScenarioFormSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
