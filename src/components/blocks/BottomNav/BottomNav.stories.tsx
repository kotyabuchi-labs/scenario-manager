import { BottomNav } from './BottomNav';

import { AuthPromptProvider } from '@/components/blocks/AuthPrompt';
import { ScenarioQuickSearchProvider } from '@/components/blocks/ScenarioQuickSearch';
import { AuthProvider } from '@/context';
import { styled } from '@/styled-system/jsx';

import type { Meta, StoryObj } from '@storybook/react';
import type { AuthUser } from '@/context/auth-context';

const mockUser: AuthUser = {
  userId: 'u_1',
  userName: 'haruka',
  discordId: 'd_1',
  nickname: 'はるか',
  avatar: null,
  role: 'MEMBER',
};

const meta = {
  title: 'Blocks/BottomNav',
  component: BottomNav,
  tags: ['autodocs'],
  globals: { viewport: { value: 'mobile1', isRotated: false } },
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/scenarios' },
    },
  },
  decorators: [
    (Story, { parameters }) => (
      <AuthProvider
        initialUser={parameters.isSignedIn ? mockUser : null}
        initialSignupAccount={null}
      >
        <AuthPromptProvider>
          <ScenarioQuickSearchProvider>
            <styled.div minHeight="[844px]" bg="bg.page">
              <Story />
            </styled.div>
          </ScenarioQuickSearchProvider>
        </AuthPromptProvider>
      </AuthProvider>
    ),
  ],
} satisfies Meta<typeof BottomNav>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 未ログイン時。右の丸いボタンからクイック操作を開ける。 */
export const Default: Story = { name: '既定' };

/** 現在のページに応じて、選んでいるタブを広げて名前を出す。 */
export const HomePage: Story = {
  name: 'ホーム',
  parameters: {
    isSignedIn: true,
    nextjs: { appDirectory: true, navigation: { pathname: '/home' } },
  },
};

/** いちばん長い名前のタブ。幅が足りない画面では、名前を出さずに白いカプセルを正円にする。 */
export const SessionsPage: Story = {
  name: 'セッション',
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions' },
    },
  },
};

/** ログイン時。マイページは下のナビに置かず、ヘッダーのアバターから開く。 */
export const SignedIn: Story = {
  name: 'ログイン中',
  parameters: {
    isSignedIn: true,
    nextjs: { appDirectory: true, navigation: { pathname: '/recruitments' } },
  },
};
