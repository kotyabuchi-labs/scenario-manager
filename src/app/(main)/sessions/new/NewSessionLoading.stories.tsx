import { PageStoryFrame } from '../../../../../.storybook/components/PageStoryFrame';
import NewSessionLoading from './loading';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/作成/Components/NewSessionLoading',
  component: NewSessionLoading,
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  decorators: [
    (Story) => (
      <PageStoryFrame>
        <Story />
      </PageStoryFrame>
    ),
  ],
} satisfies Meta<typeof NewSessionLoading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { name: '既定' };

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
