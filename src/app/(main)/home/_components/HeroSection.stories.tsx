import { mockHomeDate, mockNextSession } from './_mocks';
import { HeroSection } from './HeroSection';

import { BrowsePanel } from '@/components/blocks/BrowsePanel';
import { css } from '@/styled-system/css';

import type { Meta, StoryObj } from '@storybook/react';

const panelWidth = css({ w: 'sidePanelWidth', maxW: 'full' });

const meta = {
  title: 'Pages/Home/ホーム/Components/HeroSection',
  component: HeroSection,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div className={panelWidth}>
        <BrowsePanel layout="filter">
          <Story />
        </BrowsePanel>
      </div>
    ),
  ],
  args: {
    userName: 'たろう',
    today: mockHomeDate,
    todayLabel: '3月8日（日）',
    nextSession: mockNextSession,
  },
} satisfies Meta<typeof HeroSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Today: Story = {
  name: '当日',
  args: {
    today: '2026-03-15',
    todayLabel: '3月15日（日）',
    nextSession: { ...mockNextSession, daysUntil: 0 },
  },
};

export const Past: Story = {
  name: '過去',
  args: {
    today: '2026-03-16',
    todayLabel: '3月16日（月）',
    nextSession: { ...mockNextSession, daysUntil: -1 },
  },
};

export const NoSession: Story = {
  name: 'セッションなし',
  args: { nextSession: null },
};

export const ScheduleLoadError: Story = {
  name: '日程の取得失敗',
  args: { nextSession: 'unavailable' },
};
