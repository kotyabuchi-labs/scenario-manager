import { SectionLoadError } from './SectionLoadError';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/詳細/Components/SectionLoadError',
  component: SectionLoadError,
  parameters: { layout: 'padded' },
  args: {
    headingId: 'section-load-error-story-heading',
    title: '関連セッション',
  },
} satisfies Meta<typeof SectionLoadError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
