import { GlobalHeader } from './index';

import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/GlobalHeader',
  component: GlobalHeader,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname: '/scenarios',
      },
    },
  },
  // lg 以上では非表示（PC は SideMenu + DesktopHeader）のため、スマホ幅で描画する
  globals: {
    viewport: { value: 'smartphone390', isRotated: false },
  },
  decorators: [
    (Story) => (
      <AuthProvider initialUser={null} initialSignupAccount={null}>
        <Story />
      </AuthProvider>
    ),
  ],
} satisfies Meta<typeof GlobalHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * デフォルト（未ログイン、scenarios画面）
 */
export const Default: Story = { name: '既定' };

/**
 * ホーム画面
 */
export const HomePage: Story = {
  name: 'ホーム',
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname: '/home',
      },
    },
  },
};

/**
 * シナリオ画面
 */
export const ScenariosPage: Story = {
  name: 'シナリオ',
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname: '/scenarios',
      },
    },
  },
};

/**
 * セッション画面
 */
export const SessionsPage: Story = {
  name: 'セッション',
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname: '/sessions',
      },
    },
  },
};

/**
 * ユーザー詳細
 */
export const UserDetailPage: Story = {
  name: 'ユーザー詳細',
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname: '/users/@another_user',
      },
    },
  },
};

/** 利用者を確認できなかったとき。ログインのボタンの代わりに知らせと再試行を出す。 */
export const Unavailable: Story = {
  name: '利用者を確認できない',
  decorators: [
    (Story) => (
      <AuthProvider initialIsUnavailable>
        <Story />
      </AuthProvider>
    ),
  ],
};
