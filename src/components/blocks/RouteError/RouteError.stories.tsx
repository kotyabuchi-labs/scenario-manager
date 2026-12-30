import { expect, fn } from 'storybook/test';

import { RouteError } from './RouteError';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/RouteError',
  component: RouteError,
  args: { message: 'セッションを取得できませんでした', onRetry: fn() },
} satisfies Meta<typeof RouteError>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

/** 終わらない再試行。取得している間の表示を出し続ける。 */
const unfinishedRetry = new Promise<void>(() => {});

export const Pending: Story = {
  name: '再試行中',
  render: () => (
    <RouteError
      message="セッションを取得できませんでした"
      onRetry={() => unfinishedRetry}
    />
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: '再試行' }));
    await expect(
      canvas.getByRole('button', { name: /再試行/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  },
};
