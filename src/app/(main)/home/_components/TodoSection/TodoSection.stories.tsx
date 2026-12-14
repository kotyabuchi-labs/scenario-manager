import * as homeStyles from '../../styles';
import { mockTodos } from '../_mocks';
import { TodoSection } from './TodoSection';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Home/ホーム/Components/TodoSection',
  component: TodoSection,
  decorators: [
    (Story) => (
      <div className={homeStyles.mainColumn}>
        <Story />
      </div>
    ),
  ],
  args: { todos: mockTodos },
} satisfies Meta<typeof TodoSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: '参加申請とスケジュール提出',
};

export const Empty: Story = {
  name: 'タスクなし',
  args: { todos: [] },
};

export const LoadError: Story = {
  name: '読み込み失敗',
  args: { todos: null },
};
