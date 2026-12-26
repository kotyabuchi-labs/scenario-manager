import { OpenLoginPopup } from '../../../../.storybook/mocks/loginPopup';
import { LandingPage } from './LandingPage';

import { SystemMessage } from '@/components/blocks/SystemMessage';
import { JotaiProvider } from '@/components/providers/JotaiProvider';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Landing/トップ',
  component: LandingPage,
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/' } },
  },
  decorators: [
    (Story) => (
      <JotaiProvider>
        <SystemMessage />
        <Story />
      </JotaiProvider>
    ),
  ],
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
} satisfies Meta<typeof LandingPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Guest: Story = {
  name: '未ログイン',
  args: { isAuthenticated: false },
};

export const LoggedIn: Story = {
  name: 'ログイン済み',
  args: { isAuthenticated: true },
};

export const GuestMobile: Story = {
  name: '未ログイン（スマホ）',
  ...Guest,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const LoggedInMobile: Story = {
  name: 'ログイン済み（スマホ）',
  ...LoggedIn,
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/** 別ウィンドウでの認証が終わるまで、後ろの画面を操作できない。 */
export const LoginWaiting: Story = {
  ...Guest,
  name: 'ログイン中',
  decorators: [
    (Story) => (
      <>
        <OpenLoginPopup />
        <Story />
      </>
    ),
  ],
};
