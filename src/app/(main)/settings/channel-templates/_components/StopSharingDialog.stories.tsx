import { expect, fn, mocked, within } from 'storybook/test';

import { setTemplateSharedAction } from '../actions';
import { TEMPLATE_UNSHARE_FAILED_MESSAGE } from '../messages';
import { StopSharingDialog } from './StopSharingDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/StopSharingDialog',
  component: StopSharingDialog,
  args: {
    templateId: '01KDHTEMPLATE0000000000001',
    shareId: 'K7M2QX9R4TBN',
    open: true,
    onOpenChange: fn(),
    onLoginExpired: fn(),
    onStopped: fn(),
  },
} satisfies Meta<typeof StopSharingDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const Failed: Story = {
  name: '停止に失敗',
  beforeEach: () => {
    mocked(setTemplateSharedAction).mockResolvedValue(
      err({ message: TEMPLATE_UNSHARE_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await screen.findByRole('button', { name: '無効にする' }),
    );
    await expect(
      await screen.findByText(TEMPLATE_UNSHARE_FAILED_MESSAGE),
    ).toBeVisible();
  },
};
