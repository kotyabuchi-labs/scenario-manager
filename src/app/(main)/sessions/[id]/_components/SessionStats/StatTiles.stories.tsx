import { StatTiles } from './StatTiles';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/StatTiles',
  component: StatTiles,
  decorators: [
    (Story) => (
      <BrowsePanel layout="detail">
        <Story />
      </BrowsePanel>
    ),
  ],
  args: {
    items: [
      { label: '開催日', value: '11月22日（日）' },
      { label: 'プレイ時間', value: '5時間10分', note: '想定 4〜5時間' },
      { label: '参加者', value: '4人', note: 'GM 1・PL 3' },
    ],
  },
} satisfies Meta<typeof StatTiles>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
