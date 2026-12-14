import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
import ScenarioImportLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/インポート/Components/ScenarioImportLoading',
  component: ScenarioImportLoading,
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/scenarios/import' },
    },
  },
  decorators: [
    (Story) => (
      <PageStoryFrame>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ScenarioImportLoading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
