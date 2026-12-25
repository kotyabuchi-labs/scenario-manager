import { SectionLoadError } from './SectionLoadError';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Home/ホーム/Components/SectionLoadError',
  component: SectionLoadError,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { subject: '日程' },
} satisfies Meta<typeof SectionLoadError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
