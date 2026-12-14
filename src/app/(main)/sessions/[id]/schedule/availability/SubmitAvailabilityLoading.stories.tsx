import { PageStoryFrame } from '../../../../../../../.storybook/components/PageStoryFrame';
import SubmitAvailabilityLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title:
    'Pages/Sessions/スケジュールの提出/Components/SubmitAvailabilityLoading',
  component: SubmitAvailabilityLoading,
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof SubmitAvailabilityLoading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
