import { fn } from 'storybook/test';
import { INITIAL_VIEWPORTS } from 'storybook/viewport';

import { AuthPromptDialog } from './AuthPromptDialog';

import { LAST_LOGIN_PROVIDER_KEY } from '@/lib/lastLoginProvider';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/AuthPromptDialog',
  component: AuthPromptDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { options: INITIAL_VIEWPORTS },
  },
  args: {
    open: true,
    request: { message: 'お気に入りに追加するにはログインが必要です。' },
    onClose: fn(),
    onSelect: fn(),
  },
} satisfies Meta<typeof AuthPromptDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 前に Google でログインしたブラウザー */
const loginWithGoogleBefore = () => {
  window.localStorage.setItem(LAST_LOGIN_PROVIDER_KEY, 'google');
  return () => window.localStorage.removeItem(LAST_LOGIN_PROVIDER_KEY);
};

export const Desktop: Story = { name: '既定' };

export const MobileBottomSheet: Story = {
  name: 'スマホ',
  globals: {
    viewport: { value: 'iphone14', isRotated: false },
  },
};

export const LastUsed: Story = {
  name: '前回の方法がある',
  beforeEach: loginWithGoogleBefore,
};

export const MobileLastUsed: Story = {
  name: '前回の方法がある（スマホ）',
  beforeEach: loginWithGoogleBefore,
  globals: {
    viewport: { value: 'iphone14', isRotated: false },
  },
};
