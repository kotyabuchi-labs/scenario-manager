import { fn } from 'storybook/test';

import { UrlInputStep } from './UrlInputStep';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/インポート/Components/UrlInputStep',
  component: UrlInputStep,
  parameters: { nextjs: { appDirectory: true } },
  args: {
    onParsed: fn(),
    initialUrl: undefined,
    isAutoParsing: false,
    autoParseError: null,
    errorRef: { current: null },
  },
} satisfies Meta<typeof UrlInputStep>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const AutoParsing: Story = {
  name: '自動解析中',
  args: {
    initialUrl: 'https://talto.cc/projects/example',
    isAutoParsing: true,
  },
};

export const AutoParseFailed: Story = {
  name: '自動解析に失敗',
  args: {
    initialUrl: 'https://talto.cc/projects/example',
    autoParseError: 'ページを読み込めませんでした。URL を確認してください。',
  },
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
