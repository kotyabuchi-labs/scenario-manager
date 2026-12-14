import { SessionGroupNav } from './SessionGroupNav';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
  title: 'Pages/Sessions/共通/Components/SessionGroupNav',
  component: SessionGroupNav,
  parameters: {
    layout: 'padded',
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/sessions/history' },
    },
  },
  decorators: [
    (Story) => (
      <div className={styles.storyFrame}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SessionGroupNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithCounts: Story = {
  name: '件数あり',
  args: {
    counts: { all: 7, scheduled: 4, adjusting: 2, recruiting: 1 },
  },
};

export const WithoutCounts: Story = { name: '件数なし' };
