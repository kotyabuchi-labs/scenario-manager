import { createPublicSession } from '../../../sessions/__mocks__/sessionMocks';
import { RecruitmentCompactRow } from './RecruitmentCompactRow';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Recruitments/詳細/Components/RecruitmentCompactRow',
  component: RecruitmentCompactRow,
  args: {
    session: createPublicSession({ scheduleDate: '2026-12-13' }),
    listQuery: '',
    isSelected: false,
  },
} satisfies Meta<typeof RecruitmentCompactRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Selected: Story = { name: '選択中', args: { isSelected: true } };

export const Pending: Story = {
  name: '承認待ち',
  args: { session: createPublicSession({ scheduleDate: null }) },
};
