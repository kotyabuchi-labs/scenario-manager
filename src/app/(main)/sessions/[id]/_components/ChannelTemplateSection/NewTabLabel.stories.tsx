import { NewTabLabel } from './NewTabLabel';

import { LinkButton } from '@/components/elements/link-button';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/NewTabLabel',
  component: NewTabLabel,
  args: { children: 'Discordで開く' },
  decorators: [
    (Story) => (
      <LinkButton href="https://discord.com/" target="_blank" rel="noopener">
        <Story />
      </LinkButton>
    ),
  ],
} satisfies Meta<typeof NewTabLabel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
