import { expect, mocked, within } from 'storybook/test';

import { deleteLinkAction } from '../../actions';
import { ToolsSection } from './ToolsSection';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';
import type { SessionLink } from '../../../interface';

const link = {
  linkId: '01HLINK000000000000000001',
  sessionId: '01HSESSION0000000000000001',
  linkType: 'OTHER',
  url: 'https://example.com/a-very-long-path-for-the-session-room',
  label: '会場のリンク',
  createdAt: '2026-02-01T10:00:00Z',
  updatedAt: '2026-02-01T10:00:00Z',
} satisfies SessionLink;

const meta = {
  title: 'Pages/Sessions/詳細/Components/ToolsSection',
  component: ToolsSection,
  args: {
    links: [],
    userRole: 'manager',
    canViewLinks: true,
    sessionId: link.sessionId,
  },
} satisfies Meta<typeof ToolsSection>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = { name: '空' };
export const Guest: Story = {
  name: '未参加',
  args: { userRole: 'guest', canViewLinks: false },
};
export const LongLink: Story = {
  name: '長いリンク',
  args: { links: [link] },
};

const openDeleteDialog = async ({
  canvasElement,
  userEvent,
}: Parameters<NonNullable<Story['play']>>[0]) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: `${link.label}を削除` }),
  );
  return within(canvasElement.ownerDocument.body).findByRole('alertdialog', {
    name: `「${link.label}」を削除しますか？`,
  });
};

export const DeleteConfirmation: Story = {
  name: '削除の確認',
  args: { links: [link] },
  play: async (context) => {
    const dialog = await openDeleteDialog(context);
    await expect(dialog).toHaveAccessibleDescription(
      'このリンクをセッションから外します。',
    );
  },
};

const deleteErrorMessage = 'リンクを削除できませんでした。';

export const DeleteFailed: Story = {
  name: '削除失敗',
  args: { links: [link] },
  beforeEach: () => {
    mocked(deleteLinkAction).mockResolvedValueOnce(
      err({ message: deleteErrorMessage }),
    );
  },
  play: async (context) => {
    const dialog = within(await openDeleteDialog(context));
    await context.userEvent.click(
      dialog.getByRole('button', { name: '削除する' }),
    );
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      deleteErrorMessage,
    );
  },
};
