import { fn } from 'storybook/test';

import { ChannelRow } from './ChannelRow';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/ChannelRow',
  component: ChannelRow,
  args: {
    id: 'channel-1',
    index: 0,
    channel: {
      name: '共通情報',
      kind: 'text',
      isPerPlayer: false,
      playerAccess: 'read',
      spectatorAccess: 'hidden',
      target: 'all',
      slots: [],
    },
    isSelected: false,
    isEditing: false,
    hasIssue: false,
    isRemovable: true,
    onSelect: fn(),
    onRemove: fn(),
  },
  decorators: [
    (Story) => (
      <ol className={styles.rows}>
        <Story />
      </ol>
    ),
  ],
} satisfies Meta<typeof ChannelRow>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = { name: 'スマホ', globals: mobile };
export const Editing: Story = {
  name: '設定を開いている',
  args: { isSelected: true, isEditing: true },
};
export const PerPlayer: Story = {
  name: 'PLの数だけ作る',
  args: {
    channel: {
      name: '個別',
      kind: 'text',
      isPerPlayer: true,
      playerAccess: 'write',
      spectatorAccess: 'hidden',
      target: 'all',
      slots: [],
    },
  },
};
export const HasIssue: Story = {
  name: '要修正',
  args: {
    hasIssue: true,
    channel: {
      name: '',
      kind: 'voice',
      isPerPlayer: false,
      playerAccess: 'write',
      spectatorAccess: 'hidden',
      target: 'slots',
      slots: [],
    },
  },
};
export const Last: Story = { name: '最後の1つ', args: { isRemovable: false } };
export const LongName: Story = {
  name: '長い名前（スマホ）',
  args: {
    channel: {
      name: '探索パートで見つけた手がかりと証言をまとめておく場所'.repeat(3),
      kind: 'text',
      isPerPlayer: false,
      playerAccess: 'write',
      spectatorAccess: 'hidden',
      target: 'slots',
      slots: [1, 2, 3, 4],
    },
  },
  globals: mobile,
};
