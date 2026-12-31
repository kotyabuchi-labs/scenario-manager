import { SpeedDialFAB } from './SpeedDialFAB';

import { ScenarioQuickSearchProvider } from '@/components/blocks/ScenarioQuickSearch';
import { AuthProvider } from '@/context';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SpeedDialFAB',
  component: SpeedDialFAB,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <AuthProvider>
        <ScenarioQuickSearchProvider>
          <Story />
        </ScenarioQuickSearchProvider>
      </AuthProvider>
    ),
  ],
} satisfies Meta<typeof SpeedDialFAB>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 認証済みユーザー: 7項目（作成・検索・シェア・フィードバック・サービス情報）
 */
export const Authenticated: Story = {
  name: 'ログイン済み',
  args: {
    isAuthenticated: true,
  },
};

/**
 * 未認証ユーザー: 4項目（シナリオ検索、シェア、ログイン、サービス情報）
 */
export const Unauthenticated: Story = {
  name: '未ログイン',
  args: {
    isAuthenticated: false,
  },
};
