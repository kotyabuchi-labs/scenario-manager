import { PageStoryFrame } from '../../../../.storybook/components/PageStoryFrame';
import ProfileLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Profile/設定/Components/ProfileLoading',
  component: ProfileLoading,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/profile' } },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ProfileLoading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
