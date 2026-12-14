import { useState } from 'react';

import { Pagination } from './pagination';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Elements/Pagination',
  component: Pagination,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof Pagination>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * デフォルト（10ページ、1ページ目）
 */
export const Default: Story = {
  name: '既定',
  args: {
    page: 1,
    totalPages: 10,
    onPageChange: () => {},
  },
};

/**
 * 中間ページ
 */
export const MiddlePage: Story = {
  name: '途中のページ',
  args: {
    page: 5,
    totalPages: 10,
    onPageChange: () => {},
  },
};

/**
 * 最終ページ
 */
export const LastPage: Story = {
  name: '最後のページ',
  args: {
    page: 10,
    totalPages: 10,
    onPageChange: () => {},
  },
};

/**
 * 少ないページ数
 */
export const FewPages: Story = {
  name: 'ページが少ない',
  args: {
    page: 1,
    totalPages: 3,
    onPageChange: () => {},
  },
};

/**
 * 多いページ数
 */
export const ManyPages: Story = {
  name: 'ページが多い',
  args: {
    page: 50,
    totalPages: 100,
    onPageChange: () => {},
  },
};

/**
 * インタラクティブ
 */
export const Interactive: Story = {
  name: '操作できる',
  args: {
    page: 1,
    totalPages: 10,
    onPageChange: () => {},
  },
  render: () => {
    const [page, setPage] = useState(1);
    return <Pagination page={page} totalPages={10} onPageChange={setPage} />;
  },
};
