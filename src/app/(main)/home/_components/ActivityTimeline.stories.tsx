import { userEvent, within } from 'storybook/test';

import { mockActivities } from './_mocks';
import { ActivityTimeline } from './ActivityTimeline';

import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Home/ホーム/Components/ActivityTimeline',
  component: ActivityTimeline,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
  decorators: [
    (Story) => (
      <div className={css({ maxW: 'asideColumnWidth' })}>
        <Story />
      </div>
    ),
  ],
  args: { activities: mockActivities },
} satisfies Meta<typeof ActivityTimeline>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 4種のアクティビティが混在 */
export const Default: Story = {
  name: 'すべて',
};

export const Mobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

/** シナリオのアクティビティに切り替えた状態 */
export const ScenarioFilter: Story = {
  name: 'シナリオを表示',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('tab', { name: 'シナリオ' }));
  },
};

/** アクティビティなし */
export const Empty: Story = {
  name: 'アクティビティなし',
  args: {
    activities: [],
  },
};

export const LoadError: Story = {
  name: '読み込み失敗',
  args: { activities: null },
};
