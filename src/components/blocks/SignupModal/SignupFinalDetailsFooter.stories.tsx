import { fn } from 'storybook/test';

import { SignupFinalDetailsFooter } from './SignupFinalDetailsFooter';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SignupFinalDetailsFooter',
  component: SignupFinalDetailsFooter,
  args: { formId: 'signup-details', isSubmitting: false, onBack: fn() },
} satisfies Meta<typeof SignupFinalDetailsFooter>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Submitting: Story = {
  name: '登録中',
  args: { isSubmitting: true },
};
