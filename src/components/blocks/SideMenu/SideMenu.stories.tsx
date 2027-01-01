import { expect, userEvent, within } from 'storybook/test';
import { INITIAL_VIEWPORTS } from 'storybook/viewport';

import { SideMenu } from './SideMenu';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { AuthProvider } from '@/context';
import { css } from '@/styled-system/css';

import type { Decorator, Meta, StoryObj } from '@storybook/react';
import type { AuthUser } from '@/context/auth-context';

const previewLayout = css({
  display: 'flex',
  gap: '6',
  minHeight: 'dvh',
  p: '6',
  bg: 'bg.page',
});
const previewText = css({ m: '0', color: 'text.secondary' });

// SideMenu は PC専用（lg以上）。スマホ等の狭い画面でも確認できるよう、
// 既定でデスクトップ幅のビューポートで描画する。
const desktopViewports = {
  desktop: {
    name: 'Desktop',
    styles: { width: '1280px', height: '900px' },
    type: 'desktop' as const,
  },
  ...INITIAL_VIEWPORTS,
};

const mockUser: AuthUser = {
  userId: 'u_1',
  userName: 'haruka',
  discordId: 'd_1',
  nickname: 'はるか',
  avatar: null,
  role: 'MEMBER',
};

const withAuth =
  (user: AuthUser | null): Decorator =>
  (Story) => (
    <AuthProvider initialUser={user} initialSignupAccount={null}>
      <AuthPromptProvider>
        <Story />
      </AuthPromptProvider>
    </AuthProvider>
  );

const meta = {
  title: 'Blocks/SideMenu',
  component: SideMenu,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { options: desktopViewports },
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/scenarios' },
    },
  },
  globals: {
    viewport: { value: 'desktop', isRotated: false },
  },
  decorators: [
    // 実画面と同じく、外枠の余白の内側に置く（展開時はこの面の上に重なる）
    (Story) => (
      <div className={previewLayout}>
        <Story />
        <p className={previewText}>
          メイン領域（展開したメニューはこの上に重なる）
        </p>
      </div>
    ),
  ],
} satisfies Meta<typeof SideMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 未ログイン時の閉じたメニュー。 */
export const LoggedOut: Story = {
  name: '未ログイン',
  decorators: [withAuth(null)],
};

/** ログイン時。マイページと設定が加わる。 */
export const LoggedIn: Story = {
  name: 'ログイン済み',
  decorators: [withAuth(mockUser)],
};

/**
 * 展開状態。ホバーと同じ展開を、キーボードフォーカス（:focus-visible を含む間は展開）で再現する。
 */
export const ExpandedByKeyboard: Story = {
  name: 'キーボードで展開',
  decorators: [withAuth(mockUser)],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const scenario = canvas.getByRole('link', { name: 'シナリオ' });
    scenario.focus();
    await userEvent.tab();
    await expect(
      canvas.getByRole('link', { name: 'セッション' }),
    ).toHaveFocus();
  },
};

/** セッション画面を現在地として表示する。 */
export const ActiveSessions: Story = {
  name: 'セッションを選択中',
  decorators: [withAuth(mockUser)],
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions' } },
  },
};

/** フィードバック詳細で下のグループのリンクを現在地として表示する。 */
export const ActiveFeedback: Story = {
  name: 'フィードバックを選択中',
  decorators: [withAuth(mockUser)],
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/feedback/example' },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('link', { name: 'フィードバック' }),
    ).toHaveAttribute('aria-current', 'page');
  },
};
