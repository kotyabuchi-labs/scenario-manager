import { expect, userEvent, waitFor, within } from 'storybook/test';

import { SearchSyntaxHelp } from './SearchSyntaxHelp';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/一覧/Components/SearchSyntaxHelp',
  component: SearchSyntaxHelp,
  args: { id: 'search-syntax-help' },
} satisfies Meta<typeof SearchSyntaxHelp>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 検索欄の下に置く入口だけの状態 */
export const Default: Story = { name: '既定' };

/** 入口を押してヘルプを開いた状態 */
export const Opened: Story = {
  name: '開いた状態',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: '検索の書き方' }));

    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: '検索の書き方' },
    );
    const close = within(dialog).getByRole('button', { name: '閉じる' });
    await waitFor(() => expect(close).toHaveFocus());

    const body = within(dialog).getByRole('region', {
      name: '検索の書き方の本文',
    });
    await expect(body).toHaveAttribute('tabindex', '0');
    await expect(within(body).getByText('author:作者名')).toBeInTheDocument();
    await expect(
      within(body).getByRole('heading', { name: '入力中の操作' }),
    ).toBeInTheDocument();
  },
};
