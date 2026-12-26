import { createRef } from 'react';
import { fn } from 'storybook/test';

import { MEMBER_SEARCH_FAILED_MESSAGE } from '../../../memberSearch/messages';
import { ADD_PARTICIPANT_USER_REQUIRED_MESSAGE } from '../../messages';
import { MemberSearchField } from './MemberSearchField';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Sessions/詳細/Components/MemberSearchField',
  component: MemberSearchField,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: {
    inputRef: createRef<HTMLInputElement>(),
    query: '',
    isSearching: false,
    hasNoMatch: false,
    matchCount: 0,
    failureMessage: null,
    error: undefined,
    onQueryChange: fn(),
    onRetry: fn(),
  },
} satisfies Meta<typeof MemberSearchField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Searching: Story = {
  name: '検索中',
  args: { query: '雨宮', isSearching: true },
};

export const NoMatch: Story = {
  name: '一致なし',
  args: { query: '雨宮', hasNoMatch: true },
};

export const SearchFailed: Story = {
  name: '検索失敗',
  args: { query: '雨宮', failureMessage: MEMBER_SEARCH_FAILED_MESSAGE },
};

export const NotSelected: Story = {
  name: '利用者を選んでいない',
  args: {
    error: { type: 'validate', message: ADD_PARTICIPANT_USER_REQUIRED_MESSAGE },
  },
};
