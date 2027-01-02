import { BrowseCompactRowSkeleton } from './BrowseCompactRowSkeleton';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const list = css({ w: 'sidePanelWidth', maxW: 'full' });

const meta = {
  title: 'Blocks/BrowseCompactRowSkeleton',
  component: BrowseCompactRowSkeleton,
  decorators: [
    (Story) => (
      <ul className={list}>
        <Story />
      </ul>
    ),
  ],
} satisfies Meta<typeof BrowseCompactRowSkeleton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
