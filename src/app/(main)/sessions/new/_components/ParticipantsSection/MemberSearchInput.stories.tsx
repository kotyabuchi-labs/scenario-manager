import { expect, fn, mocked } from 'storybook/test';

import { searchUsersAction } from '../../../memberSearch/actions';
import { MEMBER_SEARCH_FAILED_MESSAGE } from '../../../memberSearch/messages';
import { MemberSearchInput } from './MemberSearchInput';

import { err } from '@/types/result';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/作成/Components/MemberSearchInput',
  component: MemberSearchInput,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    onSelect: fn(),
  },
  decorators: [
    (Story) => (
      <div style={{ width: '400px' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MemberSearchInput>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 初期状態（空の検索入力）
 */
export const Default: Story = {
  name: '既定',
  args: {
    excludeUserIds: [],
  },
};

/**
 * 一部のユーザーを除外した状態
 */
export const WithExclusions: Story = {
  name: '除外あり',
  args: {
    excludeUserIds: ['01HTESTUSER00000001AAA', '01HTESTUSER00000002BBB'],
  },
};

/**
 * 検索に失敗した状態
 */
export const SearchFailed: Story = {
  name: '検索の失敗',
  args: { excludeUserIds: [] },
  beforeEach: () => {
    mocked(searchUsersAction).mockResolvedValueOnce(
      err({ message: MEMBER_SEARCH_FAILED_MESSAGE }),
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('combobox'), 'haruka');
    await expect(await canvas.findByRole('alert')).toBeVisible();
  },
};
