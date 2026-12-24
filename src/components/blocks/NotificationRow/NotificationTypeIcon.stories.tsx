import { NotificationTypeIcon } from './NotificationTypeIcon';

import { NotificationTypes } from '@/db/enum';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/NotificationTypeIcon',
  component: NotificationTypeIcon,
  args: { type: 'APPLICATION_RECEIVED' },
} satisfies Meta<typeof NotificationTypeIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const AllTypes: Story = {
  name: 'すべての種類',
  render: () => (
    <ul>
      {Object.values(NotificationTypes).map(({ value }) => (
        <li key={value}>
          <NotificationTypeIcon type={value} /> {value}
        </li>
      ))}
    </ul>
  ),
};
