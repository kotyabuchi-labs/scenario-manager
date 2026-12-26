import { useState } from 'react';

import { Checkbox } from './checkbox';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Checkbox',
  component: Checkbox,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    checked: {
      control: 'boolean',
    },
    disabled: {
      control: 'boolean',
    },
  },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * デフォルト状態
 */
export const Default: Story = { name: '既定', args: {} };

/**
 * チェック済み
 */
export const Checked: Story = {
  name: 'チェックあり',
  args: {
    checked: true,
  },
};

/**
 * 未チェック
 */
export const Unchecked: Story = {
  name: 'チェックなし',
  args: {
    checked: false,
  },
};

/**
 * 無効状態
 */
export const Disabled: Story = {
  name: '無効',
  args: {
    disabled: true,
  },
};

/**
 * ラベル付き
 */
export const WithLabel: Story = {
  name: 'ラベルつき',
  args: {
    children: '利用規約に同意する',
  },
};

/**
 * 1件ずつが面になった選択肢
 */
export const Card: Story = {
  name: '面の選択肢',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <Checkbox variant="card" defaultChecked>
        11月29日（日）20:00〜23:00
      </Checkbox>
      <Checkbox variant="card">12月6日（日）20:00〜23:00</Checkbox>
    </div>
  ),
};

/**
 * 制御コンポーネント
 */
export const Controlled: Story = {
  name: '外部で制御',
  render: () => {
    const [isChecked, setIsChecked] = useState(false);
    return (
      <Checkbox
        checked={isChecked}
        onCheckedChange={(details) => setIsChecked(details.checked as boolean)}
      >
        {isChecked ? 'チェック済み' : '未チェック'}
      </Checkbox>
    );
  },
};

/**
 * フォームでの使用
 */
export const InForm: Story = {
  name: 'フォームの中',
  render: () => (
    <form>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Checkbox name="terms" value="agreed">
          利用規約に同意する
        </Checkbox>
        <Checkbox name="newsletter" value="subscribed">
          ニュースレターを受け取る
        </Checkbox>
        <Checkbox name="marketing" value="opted-in" disabled>
          マーケティングメールを受け取る（現在利用不可）
        </Checkbox>
      </div>
    </form>
  ),
};
