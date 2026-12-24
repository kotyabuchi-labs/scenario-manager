import { expect, fn, userEvent, within } from 'storybook/test';

import { DesktopHeader } from './DesktopHeader';

import { AuthProvider } from '@/context';

import type { Decorator, Meta, StoryObj } from '@storybook/react';
import type { AuthUser } from '@/context/auth-context';

const mockUser: AuthUser = {
  userId: 'u_1',
  discordId: 'd_1',
  nickname: 'はるか',
  avatar: null,
  role: 'MEMBER',
};

const withAuth =
  (user: AuthUser | null): Decorator =>
  (Story) => (
    <AuthProvider initialUser={user} initialDiscordMeta={null}>
      <Story />
    </AuthProvider>
  );

// PC（lg以上）専用。背景の上に直接置かれる見た目を確認する
const meta = {
  title: 'Layouts/DesktopHeader',
  component: DesktopHeader,
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    nextjs: { appDirectory: true, navigation: { pathname: '/scenarios' } },
  },
  args: { onLogout: fn(async () => {}) },
  decorators: [
    (Story) => (
      <div style={{ padding: '24px', background: 'var(--colors-bg-page)' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DesktopHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ログイン済み。右上にユーザーメニューのアバター。 */
export const SignedIn: Story = {
  name: 'ログイン済み',
  decorators: [withAuth(mockUser)],
};

/** ユーザーメニューを開いた状態。 */
export const UserMenuOpen: Story = {
  name: 'ユーザーメニューを開いた状態',
  decorators: [withAuth(mockUser)],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'ユーザーメニュー: はるか' }),
    );
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByRole('menuitem', { name: 'ログアウト' }),
    ).toBeVisible();
  },
};

/** 未ログイン。同じ位置にログインボタン。 */
export const Guest: Story = {
  name: '未ログイン',
  decorators: [withAuth(null)],
};

/** プロフィール設定の区分名。 */
export const ProfileSettings: Story = {
  name: 'プロフィール設定',
  decorators: [withAuth(mockUser)],
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: '/profile' } },
  },
};

/** シナリオ登録の入口から既存のダイアログを開く。 */
export const ScenarioRegisterOpen: Story = {
  name: 'シナリオ登録を開いた状態',
  decorators: [withAuth(mockUser)],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: 'シナリオを登録' }),
    );
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByRole('dialog', { name: 'シナリオを登録' }),
    ).toBeVisible();
  },
};

/** フィードバック詳細にも投稿の入口を表示する。 */
export const FeedbackDetail: Story = {
  name: 'フィードバック詳細',
  decorators: [withAuth(mockUser)],
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/feedback/example' },
    },
  },
};

/** セッションの区分名を表示する入力画面。 */
export const ScheduleSubmit: Story = {
  name: 'スケジュールの提出',
  decorators: [withAuth(mockUser)],
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions/example/schedule/availability' },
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
