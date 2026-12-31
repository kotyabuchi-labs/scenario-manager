import { sharedTemplate } from '../__mocks__/templates';
import { SharedTemplateContent } from './SharedTemplateContent';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/SharedTemplateContent',
  component: SharedTemplateContent,
  args: { template: sharedTemplate },
} satisfies Meta<typeof SharedTemplateContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = {
  name: 'スマホ',
  globals: { viewport: { value: 'smartphone390', isRotated: false } },
};
export const LongName: Story = {
  name: '長い名前',
  args: {
    template: { ...sharedTemplate, name: '長い名前のテンプレート'.repeat(4) },
  },
};
