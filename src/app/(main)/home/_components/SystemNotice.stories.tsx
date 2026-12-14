import { SystemNotice } from './SystemNotice';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Home/ホーム/Components/SystemNotice',
  component: SystemNotice,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
  decorators: [
    (Story) => (
      <div className={css({ maxW: 'sidePanelWidth', mx: 'auto' })}>
        <BrowsePanel layout="filter">
          <Story />
        </BrowsePanel>
      </div>
    ),
  ],
} satisfies Meta<typeof SystemNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
