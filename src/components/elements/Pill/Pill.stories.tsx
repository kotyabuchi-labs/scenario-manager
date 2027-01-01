import { Pill } from './Pill';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Pill',
  component: Pill,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    tone: {
      control: 'select',
      options: [
        'gray',
        'green',
        'pink',
        'orange',
        'red',
        'purple',
        'muted',
        'neutralSubtle',
        'card',
      ],
    },
    size: {
      control: 'inline-radio',
      options: ['xs', 'sm', 'md'],
    },
    dot: { control: 'boolean' },
  },
} satisfies Meta<typeof Pill>;

export default meta;
type Story = StoryObj<typeof meta>;

const pillGroup = css({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '2',
});

/**
 * デフォルト（静的・グレー）
 */
export const Default: Story = {
  name: '既定',
  args: {
    children: 'ラベル',
  },
};

/**
 * 固定色のトーン
 */
export const Tones: Story = {
  name: '色調',
  args: { children: 'tone' },
  render: () => (
    <div className={pillGroup}>
      <Pill tone="gray">gray</Pill>
      <Pill tone="green">green</Pill>
      <Pill tone="pink">pink</Pill>
      <Pill tone="orange">orange</Pill>
      <Pill tone="red">red</Pill>
      <Pill tone="purple">purple</Pill>
      <Pill tone="muted">muted</Pill>
      <Pill tone="neutralSubtle">neutralSubtle</Pill>
      <Pill tone="card">card</Pill>
    </div>
  ),
};
/**
 * ドット付き（ステータス表示）
 */
export const WithDot: Story = {
  name: '点つき',
  args: { children: 'dot' },
  render: () => (
    <div className={pillGroup}>
      <Pill tone="pink" dot>
        募集中
      </Pill>
      <Pill tone="green" dot>
        参加予定
      </Pill>
      <Pill tone="orange" dot>
        締切間近
      </Pill>
      <Pill tone="green" dot>
        完了
      </Pill>
    </div>
  ),
};

/**
 * サイズ
 */
export const Sizes: Story = {
  name: 'サイズ',
  args: { children: 'size' },
  render: () => (
    <div className={pillGroup}>
      <Pill size="xs" tone="green">
        XS
      </Pill>
      <Pill size="sm" tone="green">
        Small
      </Pill>
      <Pill size="md" tone="green">
        Medium
      </Pill>
    </div>
  ),
};
