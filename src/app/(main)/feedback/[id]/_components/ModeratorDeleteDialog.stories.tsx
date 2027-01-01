import { fn } from 'storybook/test';

import {
  DELETE_FAILED_MESSAGE,
  DELETE_UNCONFIRMED_MESSAGE,
} from '../../messages';
import { ModeratorDeleteDialog } from './ModeratorDeleteDialog';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/ModeratorDeleteDialog',
  component: ModeratorDeleteDialog,
  args: {
    open: true,
    onOpenChange: fn(),
    feedbackTitle: '募集一覧でシステムを2つ選ぶと、1件も出なくなる',
    onConfirm: fn(),
    pending: false,
    error: null,
  },
} satisfies Meta<typeof ModeratorDeleteDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const Mobile: Story = { name: 'スマホ', globals: mobile };
export const Pending: Story = { name: '削除中', args: { pending: true } };
export const Failed: Story = {
  name: '削除失敗',
  args: { error: DELETE_FAILED_MESSAGE },
};
export const Unconfirmed: Story = {
  name: '結果が分からない',
  args: { error: DELETE_UNCONFIRMED_MESSAGE },
};
