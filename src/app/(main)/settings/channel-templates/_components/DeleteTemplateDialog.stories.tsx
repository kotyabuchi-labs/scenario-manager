import { expect, fn, mocked, within } from 'storybook/test';

import { deleteChannelTemplateAction } from '../actions';
import { DeleteTemplateDialog } from './DeleteTemplateDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/DeleteTemplateDialog',
  component: DeleteTemplateDialog,
  args: {
    templateId: '01KDHTEMPLATE0000000000001',
    name: 'いつものCoC卓',
    sessionCount: 0,
    open: true,
    onOpenChange: fn(),
    onDeleted: fn(),
  },
} satisfies Meta<typeof DeleteTemplateDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const UsedBySessions: Story = {
  name: '使っているセッションがある',
  args: { sessionCount: 2 },
};
export const CountUnavailable: Story = {
  name: 'セッションの件数の取得失敗',
  args: { sessionCount: null },
};
export const Failed: Story = {
  name: '削除に失敗',
  beforeEach: () => {
    mocked(deleteChannelTemplateAction).mockResolvedValue(
      err({ message: 'テンプレートを削除できませんでした' }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await screen.findByRole('button', { name: '削除する' }),
    );
    await expect(
      await screen.findByText('テンプレートを削除できませんでした'),
    ).toBeVisible();
  },
};
