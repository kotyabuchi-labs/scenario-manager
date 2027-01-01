import { useArgs } from 'storybook/preview-api';
import { expect, fn, mocked, within } from 'storybook/test';

import { setTemplateSharedAction } from '../actions';
import { ShareTemplateDialog } from './ShareTemplateDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ShareTemplateDialog',
  component: ShareTemplateDialog,
  args: {
    templateId: '01KDHTEMPLATE0000000000001',
    shareId: null,
    open: true,
    onOpenChange: fn(),
    onShareIdChange: fn(),
  },
  render: (args) => {
    const [, updateArgs] = useArgs();

    return (
      <ShareTemplateDialog
        {...args}
        onShareIdChange={(shareId) => {
          args.onShareIdChange(shareId);
          updateArgs({ shareId });
        }}
      />
    );
  },
} satisfies Meta<typeof ShareTemplateDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '共有していない' };
export const DefaultMobile: Story = {
  name: '共有していない（スマホ）',
  globals: mobile,
};
export const Shared: Story = {
  name: '共有中',
  args: { shareId: 'K7M2QX9R4TBN' },
};
export const SharedMobile: Story = {
  name: '共有中（スマホ）',
  args: { shareId: 'K7M2QX9R4TBN' },
  globals: mobile,
};
export const Failed: Story = {
  name: '共有の開始に失敗',
  beforeEach: () => {
    mocked(setTemplateSharedAction).mockResolvedValue(
      err({ message: 'テンプレートを共有できませんでした' }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await screen.findByRole('switch', { name: 'リンクと ID で共有' }),
    );
    await expect(
      await screen.findByText('テンプレートを共有できませんでした'),
    ).toBeVisible();
  },
};
