import { within } from 'storybook/test';

import { AuthPromptProvider } from './AuthPromptProvider';
import { LoginRequired } from './LoginRequired';

import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/LoginRequired',
  component: LoginRequired,
  args: {
    message: '参加申請を管理するにはログインが必要です',
  },
  decorators: [
    (Story) => (
      <AuthProvider>
        <AuthPromptProvider>
          <Story />
        </AuthPromptProvider>
      </AuthProvider>
    ),
  ],
} satisfies Meta<typeof LoginRequired>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Dismissed: Story = {
  name: '案内を閉じた状態',
  args: { title: '参加申請管理' },
  play: async ({ canvasElement, userEvent }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: 'ログイン / 新規登録' },
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'あとで' }),
    );
  },
};
