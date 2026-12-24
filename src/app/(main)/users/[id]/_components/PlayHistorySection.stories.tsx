import { expect } from 'storybook/test';

import { ownUserViewModel } from '../__mocks__/userDetail';
import { PlayHistorySection } from './PlayHistorySection';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Users/詳細/Components/PlayHistorySection',
  component: PlayHistorySection,
  args: { playHistory: ownUserViewModel.playHistory },
  decorators: [
    (Story) => (
      <article className={styles.detail_article}>
        <Story />
      </article>
    ),
  ],
} satisfies Meta<typeof PlayHistorySection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = { name: 'すべて' };
export const GM: Story = {
  name: 'GMで絞り込み',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('radio', { name: 'GM' }));
    await expect(
      canvas.getByRole('radio', { name: 'GM', checked: true }),
    ).toBeVisible();
  },
};
export const Limited: Story = {
  name: '100件を超える',
  args: { playHistory: { ...ownUserViewModel.playHistory, isLimited: true } },
};
export const Empty: Story = {
  name: '記録なし',
  args: { playHistory: { months: [], isLimited: false } },
};
