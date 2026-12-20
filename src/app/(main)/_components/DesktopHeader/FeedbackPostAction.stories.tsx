import { expect, userEvent, within } from 'storybook/test';

import { FeedbackPostAction } from './FeedbackPostAction';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Layouts/FeedbackPostAction',
  component: FeedbackPostAction,
} satisfies Meta<typeof FeedbackPostAction>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Open: Story = {
  name: '開いた状態',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'フィードバックを送る' }),
    );
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByRole('dialog', { name: 'フィードバックを送る' }),
    ).toBeVisible();
  },
};
