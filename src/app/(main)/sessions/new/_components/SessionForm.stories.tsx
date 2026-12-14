import {
  filledSessionValues,
  mockSystems,
} from '../__mocks__/sessionFormMocks';
import { scenarioFixture } from './ScenarioSelectSection/fixtures';
import { SessionForm } from './SessionForm';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/作成/Components/SessionForm',
  component: SessionForm,
  parameters: {
    layout: 'fullscreen',
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
  tags: ['autodocs'],
} satisfies Meta<typeof SessionForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * デフォルト表示状態（空のフォーム）
 */
export const Default: Story = {
  name: '既定',
  args: {
    systems: mockSystems,
  },
};

/**
 * シナリオ選択済み状態
 */
export const WithScenario: Story = {
  name: 'シナリオあり',
  args: {
    systems: mockSystems,
    initialScenario: scenarioFixture,
    defaultValues: {
      sessionName: '狂気山脈セッション',
      sessionDescription: '狂気山脈を遊びましょう',
    },
  },
};

/**
 * 全項目入力済み状態
 */
export const Filled: Story = {
  name: '入力済み',
  args: {
    systems: mockSystems,
    defaultValues: filledSessionValues,
  },
};

/**
 * 最小構成（必須項目のみ）
 */
export const MinimalRequired: Story = {
  name: '必須項目のみ',
  args: {
    systems: mockSystems,
    defaultValues: {
      sessionName: 'シンプルなセッション',
      sessionDescription: '気軽に遊びましょう',
    },
  },
};

/**
 * フォロワー限定公開
 */
export const FollowersOnly: Story = {
  name: 'フォロワー限定',
  args: {
    systems: mockSystems,
    defaultValues: {
      sessionName: '身内向けセッション',
      sessionDescription: 'フォロワー限定で募集します',
      visibility: 'FOLLOWERS_ONLY',
    },
  },
};

/**
 * バリデーションエラー状態
 */
export const WithErrors: Story = {
  name: 'エラーあり',
  args: {
    systems: mockSystems,
    errors: {
      sessionName: { message: 'セッション名は必須です', type: 'required' },
      sessionDescription: { message: '募集文は必須です', type: 'required' },
    },
  },
};

/**
 * 送信中状態
 */
export const Submitting: Story = {
  name: '送信中',
  args: {
    systems: mockSystems,
    isSubmitting: true,
    defaultValues: {
      sessionName: 'テストセッション',
      sessionDescription: 'テスト説明',
    },
  },
};
