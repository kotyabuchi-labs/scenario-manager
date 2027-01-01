import { fn } from 'storybook/test';

import { SignupAccountRow } from './SignupAccountRow';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Blocks/SignupAccountRow',
  component: SignupAccountRow,
  args: {
    provider: 'google',
    accountName: 'akane@example.com',
    isRestarting: false,
    onRestart: fn(),
  },
} satisfies Meta<typeof SignupAccountRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Discord: Story = {
  name: 'Discord',
  args: { provider: 'discord', accountName: 'taro_trpg' },
};

export const LongName: Story = {
  name: '長いメールアドレス（スマホ）',
  args: {
    accountName: 'akane.no.trpg.session.account.2026@mail.example.com',
  },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const NoName: Story = {
  name: 'アカウントの名前が無い',
  args: { accountName: null },
};

export const Restarting: Story = {
  name: 'ログインをやめている途中',
  args: { isRestarting: true },
};
