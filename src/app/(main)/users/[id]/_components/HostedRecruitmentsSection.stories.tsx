import { ownUserViewModel } from '../__mocks__/userDetail';
import { HostedRecruitmentsSection } from './HostedRecruitmentsSection';
import * as styles from './styles';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Users/詳細/Components/HostedRecruitmentsSection',
  component: HostedRecruitmentsSection,
  args: { hostedRecruitments: ownUserViewModel.hostedRecruitments },
  decorators: [
    (Story) => (
      <article className={styles.detail_article}>
        <Story />
      </article>
    ),
  ],
} satisfies Meta<typeof HostedRecruitmentsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '募集あり' };
export const Empty: Story = {
  name: '募集なし',
  args: { hostedRecruitments: [] },
};
