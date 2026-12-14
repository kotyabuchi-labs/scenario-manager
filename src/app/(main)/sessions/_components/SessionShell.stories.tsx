import { SessionPagePanel } from './SessionPagePanel';
import { SessionShell } from './SessionShell';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/一覧/Components/SessionShell',
  component: SessionShell,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true, navigation: { pathname: '/sessions' } },
  },
  args: {
    basePath: '/sessions',
    list: (
      <SessionPagePanel title="セッション">
        <p>星降る夜の約束</p>
      </SessionPagePanel>
    ),
  },
} satisfies Meta<typeof SessionShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ListOnly: Story = { name: '一覧のみ' };
export const DetailOpen: Story = {
  name: '詳細を開いた状態',
  args: { children: <h1>星降る夜の約束</h1> },
  parameters: {
    nextjs: {
      navigation: { pathname: '/sessions/01ARZ3NDEKTSV4RRFFQ69G5FAV' },
    },
  },
  globals: { viewport: { value: 'desktop1920', isRotated: false } },
};
