import { ScenarioResultStatus } from './ScenarioResultStatus';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Scenarios/一覧/Components/ScenarioResultStatus',
  component: ScenarioResultStatus,
  args: {
    totalCount: 128,
    conditionKey: '/scenarios',
    isSearching: false,
    isCountUnknown: false,
  },
} satisfies Meta<typeof ScenarioResultStatus>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
/** 条件や並び順を変えて取り直している間は、前の件数を残す */
export const Searching: Story = { name: '検索中', args: { isSearching: true } };
