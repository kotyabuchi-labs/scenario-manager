import { fn } from 'storybook/test';

import { MEMBER_SEARCH_FAILED_MESSAGE } from '../../memberSearch/messages';
import { SCENARIO_SEARCH_FAILED } from '../../new/searchFailedMessages';
import { SearchFailure } from './SearchFailure';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/共通/Components/SearchFailure',
  component: SearchFailure,
  args: { message: MEMBER_SEARCH_FAILED_MESSAGE, onRetry: fn() },
} satisfies Meta<typeof SearchFailure>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const WithReason: Story = {
  name: '理由つき',
  args: {
    message: `${SCENARIO_SEARCH_FAILED}。利用者を確認できませんでした。時間をおいて再度お試しください`,
  },
};

export const MobileWithReason: Story = {
  ...WithReason,
  name: '理由つき（スマホ）',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
