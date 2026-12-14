import { PageStoryFrame } from '../../../../../../../.storybook/components/PageStoryFrame';
import ScheduleConfirmLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/日程の確定/Components/ScheduleConfirmLoading',
  component: ScheduleConfirmLoading,
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof ScheduleConfirmLoading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
