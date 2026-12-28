import { isNil } from 'ramda';
import { expect, fn, userEvent, within } from 'storybook/test';

import {
  PageStoryFrame,
  pageStoryUser,
} from '../../../../../.storybook/components/PageStoryFrame';
import { OpenLoginPopup } from '../../../../../.storybook/mocks/loginPopup';
import { MainLayoutContent } from './MainLayoutContent';

import { Modal } from '@/components/elements/modal';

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

/** 画面に固定した部品が、ダイアログの幕より下の段にあることを確かめる。 */
const expectBelowBackdrop = async (
  canvasElement: HTMLElement,
  selector: string,
) => {
  const fixed = canvasElement.querySelector(selector);
  const backdrop = canvasElement.ownerDocument.querySelector(
    '[data-scope="dialog"][data-part="backdrop"]',
  );
  if (isNil(fixed) || isNil(backdrop)) {
    throw new Error('固定した部品かダイアログの幕が見つかりません');
  }
  await expect(Number(getComputedStyle(fixed).zIndex)).toBeLessThan(
    Number(getComputedStyle(backdrop).zIndex),
  );
};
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

/** ダイアログを開いている間は、右下のクイック操作のボタンも幕の下で暗くなる。 */
export const DialogOpen: Story = {
  name: 'ダイアログ表示中',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  args: {
    children: (
      <>
        <h1>セッション</h1>
        <Modal open onOpenChange={fn()} title="参加を取り消しますか？">
          <p>取り消すと、もう一度申請が必要です。</p>
        </Modal>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    await expectBelowBackdrop(
      canvasElement,
      ':has(> [aria-controls="desktop-quick-actions"])',
    );
  },
};

/** スマホでは、下のナビとクイック操作のボタンも幕の下で暗くなる。 */
export const DialogOpenMobile: Story = {
  ...DialogOpen,
  name: 'ダイアログ表示中（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
  play: async ({ canvasElement }) => {
    await expectBelowBackdrop(canvasElement, '[data-bottom-nav-collapsed]');
  },
};

/** 別ウィンドウでの認証が終わるまで、後ろの画面を操作できない。 */
export const LoginWaiting: Story = {
  name: 'ログイン中',
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  args: {
    isAuthenticated: false,
    children: (
      <>
        <h1>セッション</h1>
        <OpenLoginPopup />
      </>
    ),
  },
};
