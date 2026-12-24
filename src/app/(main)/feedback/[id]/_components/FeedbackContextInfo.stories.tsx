import { mockFeedbackContext } from '../../__mocks__/feedbackDetailMocks';
import { FeedbackContextInfo } from './FeedbackContextInfo';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Feedback/詳細/Components/FeedbackContextInfo',
  component: FeedbackContextInfo,
  parameters: { layout: 'padded' },
  args: { context: mockFeedbackContext },
} satisfies Meta<typeof FeedbackContextInfo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };

export const Unknown: Story = {
  name: '記録なし',
  args: { context: { pageUrl: null, browserInfo: null, appVersion: null } },
};

export const LongPageUrl: Story = {
  name: '長い URL',
  args: {
    context: {
      ...mockFeedbackContext,
      pageUrl: `https://scenario-manager.example.com/scenarios?q=${'%E5%A4%9C'.repeat(40)}`,
    },
  },
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};

export const NotLinkable: Story = {
  name: 'リンクにできない URL',
  args: {
    context: { ...mockFeedbackContext, pageUrl: 'javascript:alert(1)' },
  },
};
