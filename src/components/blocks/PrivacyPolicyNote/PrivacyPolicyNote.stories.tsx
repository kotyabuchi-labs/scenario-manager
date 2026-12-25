import { PrivacyPolicyNote } from './PrivacyPolicyNote';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/PrivacyPolicyNote',
  component: PrivacyPolicyNote,
  tags: ['autodocs'],
} satisfies Meta<typeof PrivacyPolicyNote>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
