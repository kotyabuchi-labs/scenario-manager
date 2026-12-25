import { Avatar } from './avatar';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Avatar',
  component: Avatar,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    size: {
      control: 'select',
      options: ['xs', 'sm', 'md', 'md-plus', 'lg', 'xl', 'xl-plus', '2xl'],
    },
    shape: {
      control: 'select',
      options: ['circle', 'square'],
    },
    tone: {
      control: 'select',
      options: ['primary', 'neutral'],
    },
  },
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * デフォルト状態（フォールバック表示）
 */
export const Default: Story = { name: '既定', args: {} };

/**
 * 画像あり
 */
export const WithImage: Story = {
  name: '画像あり',
  args: {
    src: '/storybook/avatar-haruka.jpg',
    alt: 'ユーザーアバター',
  },
};

/**
 * フォールバック（画像なし）
 */
export const WithFallback: Story = {
  name: '代替表示',
  args: {
    alt: 'ユーザーアバター',
  },
};

/**
 * 画像の読み込みに失敗すると、画像が無いときと同じ代わりの表示になる
 */
export const LoadError: Story = {
  name: '読み込み失敗',
  args: {
    src: 'data:image/png;base64,',
    alt: 'ユーザーアバター',
    initial: '山',
  },
};

/**
 * サイズ: xs（24px）
 */
export const SizeXs: Story = {
  name: 'サイズ XS',
  args: {
    size: 'xs',
  },
};

/**
 * サイズ: sm（28px）
 */
export const SizeSm: Story = {
  name: 'サイズ SM',
  args: {
    size: 'sm',
  },
};

/**
 * サイズ: md（36px、デフォルト）
 */
export const SizeMd: Story = {
  name: 'サイズ MD',
  args: {
    size: 'md',
  },
};

/**
 * サイズ: lg（44px）
 */
export const SizeLg: Story = {
  name: 'サイズ LG',
  args: {
    size: 'lg',
  },
};

/**
 * サイズ: xl（64px）
 */
export const SizeXl: Story = {
  name: 'サイズ XL',
  args: {
    size: 'xl',
  },
};

export const SizeXlPlus: Story = {
  name: 'サイズ XL プラス',
  args: { size: 'xl-plus' },
};

export const Size2Xl: Story = { name: 'サイズ 2XL', args: { size: '2xl' } };

/**
 * 2つの形と5段のサイズをイニシャルで比較する。
 */
export const ShapesAndSizes: Story = {
  name: '形とサイズ',
  render: () => (
    <div className={styles.avatarStory_grid}>
      <div className={styles.avatarStory_row}>
        <Avatar shape="circle" size="xs" initial="あ" />
        <Avatar shape="circle" size="sm" initial="あ" />
        <Avatar shape="circle" size="md" initial="あ" />
        <Avatar shape="circle" size="lg" initial="あ" />
        <Avatar shape="circle" size="xl" initial="あ" />
      </div>
      <div className={styles.avatarStory_row}>
        <Avatar shape="square" size="xs" initial="あ" />
        <Avatar shape="square" size="sm" initial="あ" />
        <Avatar shape="square" size="md" initial="あ" />
        <Avatar shape="square" size="lg" initial="あ" />
        <Avatar shape="square" size="xl" initial="あ" />
      </div>
    </div>
  ),
};

/**
 * カスタムフォールバック
 */
export const CustomFallback: Story = {
  name: '代替表示の指定',
  args: {
    fallback: <span>AB</span>,
  },
};
