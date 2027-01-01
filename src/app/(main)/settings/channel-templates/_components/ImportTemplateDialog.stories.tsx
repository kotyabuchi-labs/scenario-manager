import { expect, fn, mocked, within } from 'storybook/test';

import { openedShareLink } from '../__mocks__/templates';
import {
  importSharedTemplateAction,
  previewSharedTemplateAction,
} from '../actions';
import {
  SHARED_TEMPLATE_NOT_FOUND_MESSAGE,
  SHARED_TEMPLATE_READ_FAILED_MESSAGE,
  TEMPLATE_IMPORT_FAILED_MESSAGE,
} from '../messages';
import { ImportTemplateDialog } from './ImportTemplateDialog';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ImportTemplateDialog',
  component: ImportTemplateDialog,
  args: {
    open: true,
    onOpenChange: fn(),
    shareLink: null,
    isLimitReached: false,
    onLoginExpired: fn(),
    onImported: fn(),
  },
} satisfies Meta<typeof ImportTemplateDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: 'リンクか ID を入力する' };
export const DefaultMobile: Story = {
  name: 'リンクか ID を入力する（スマホ）',
  globals: mobile,
};
export const NotFound: Story = {
  name: '見つからない',
  beforeEach: () => {
    mocked(previewSharedTemplateAction).mockResolvedValue(
      err({ message: SHARED_TEMPLATE_NOT_FOUND_MESSAGE, isNotFound: true }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.type(
      await screen.findByRole('textbox', { name: 'リンクか ID' }),
      'K7M2-QX9R-4TBX',
    );
    await userEvent.click(screen.getByRole('button', { name: '内容を見る' }));
    await expect(
      await screen.findByText(SHARED_TEMPLATE_NOT_FOUND_MESSAGE),
    ).toBeVisible();
  },
};
export const ReadFailed: Story = {
  name: '読み込みに失敗した',
  beforeEach: () => {
    mocked(previewSharedTemplateAction).mockResolvedValue(
      err({ message: SHARED_TEMPLATE_READ_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.type(
      await screen.findByRole('textbox', { name: 'リンクか ID' }),
      'K7M2-QX9R-4TBN',
    );
    await userEvent.click(screen.getByRole('button', { name: '内容を見る' }));
    await expect(
      await screen.findByText(SHARED_TEMPLATE_READ_FAILED_MESSAGE),
    ).toBeVisible();
  },
};
export const Content: Story = {
  name: '内容を見る',
  args: { shareLink: openedShareLink },
};
export const ContentMobile: Story = {
  ...Content,
  name: '内容を見る（スマホ）',
  globals: mobile,
};
export const ImportFailed: Story = {
  name: '追加に失敗した',
  args: { shareLink: openedShareLink },
  beforeEach: () => {
    mocked(importSharedTemplateAction).mockResolvedValue(
      err({ message: TEMPLATE_IMPORT_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvasElement, userEvent }) => {
    const screen = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await screen.findByRole('button', { name: '自分のテンプレートに追加' }),
    );
    await expect(
      await screen.findByText(TEMPLATE_IMPORT_FAILED_MESSAGE),
    ).toBeVisible();
  },
};
export const LimitReached: Story = {
  name: '上限に達した',
  args: { shareLink: openedShareLink, isLimitReached: true },
};
export const LimitReachedMobile: Story = {
  ...LimitReached,
  name: '上限に達した（スマホ）',
  globals: mobile,
};
