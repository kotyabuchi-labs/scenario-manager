import { ownUserViewModel } from '../__mocks__/userDetail';
import { UserReviewsSection } from './UserReviewsSection';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Users/詳細/Components/UserReviewsSection',
  component: UserReviewsSection,
  args: {
    reviews: ownUserViewModel.reviews,
    reviewCount: ownUserViewModel.reviewCount,
  },
} satisfies Meta<typeof UserReviewsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '公開レビューとネタバレ' };
export const Empty: Story = {
  name: 'レビューなし',
  args: { reviews: [], reviewCount: 0 },
};
