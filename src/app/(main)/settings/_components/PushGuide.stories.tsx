import { PushGuide } from './PushGuide';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/アプリ設定/Components/PushGuide',
  component: PushGuide,
  args: { place: 'address-bar' },
} satisfies Meta<typeof PushGuide>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const Safari: Story = { name: 'Safari', args: { place: 'safari' } };
export const AndroidBrowser: Story = {
  name: 'Android のブラウザ',
  args: { place: 'android-browser' },
};
export const AndroidApp: Story = {
  name: 'ホーム画面に追加した Android',
  args: { place: 'android-app' },
};
export const IosApp: Story = {
  name: 'ホーム画面に追加した iPhone',
  args: { place: 'ios-app' },
};
export const IosBrowser: Story = {
  name: 'ホーム画面に追加する前の iPhone',
  args: { place: 'ios-browser' },
};
