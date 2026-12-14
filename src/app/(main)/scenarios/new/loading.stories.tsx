import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
import ScenarioNewLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/作成/Components/ScenarioNewLoading',
  component: ScenarioNewLoading,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/scenarios/new' } },
  },
  decorators: [
    (Story) => (
      <PageStoryFrame>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ScenarioNewLoading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
