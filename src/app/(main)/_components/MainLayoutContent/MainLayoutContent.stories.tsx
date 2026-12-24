import { expect, userEvent, within } from 'storybook/test';

import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import { MainLayoutContent } from './MainLayoutContent';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Layouts/MainLayoutContent',
  component: MainLayoutContent,
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/sessions' } },
  },
  args: {
    isAuthenticated: true,
    discordDmPrompt: null,
    onLogout: async () => {},
    children: <h1>セッション</h1>,
  },
  render: (args) => (
    <PageStoryFrame user={args.isAuthenticated ? pageStoryUser : null}>
      {args.children}
    </PageStoryFrame>
  ),
} satisfies Meta<typeof MainLayoutContent>;
export default meta;
type Story = StoryObj<typeof meta>;
export const SignedIn: Story = { name: 'ログイン済み' };
export const Guest: Story = {
  name: '未ログイン',
  args: { isAuthenticated: false },
};
/** PC の SideMenu をキーボードフォーカスで展開し、メイン領域の上に重なることを確認する。 */
export const SideMenuExpanded: Story = {
  name: 'サイドメニュー展開',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const sideMenu = canvas.getByRole('complementary', {
      name: 'メインナビゲーション',
    });
    within(sideMenu).getByRole('link', { name: 'セッション' }).focus();
    await userEvent.tab();
    await expect(
      within(sideMenu).getByRole('link', { name: 'スケジュール' }),
    ).toHaveFocus();
  },
};
