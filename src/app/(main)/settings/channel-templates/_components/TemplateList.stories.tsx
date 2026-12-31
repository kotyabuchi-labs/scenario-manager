import { fn } from 'storybook/test';

import { cocTemplate, fullTemplates, templates } from '../__mocks__/templates';
import { TemplateList } from './TemplateList';

import type { Meta, StoryObj } from '@storybook/react';

const meta = {
  title: 'Pages/Settings/チャンネル構成/Components/TemplateList',
  component: TemplateList,
  args: {
    templates,
    currentId: cocTemplate.templateId,
    shareLink: null,
    onImported: fn(),
  },
} satisfies Meta<typeof TemplateList>;

export default meta;
type Story = StoryObj<typeof meta>;

const mobile = { viewport: { value: 'smartphone390', isRotated: false } };

export const Default: Story = { name: '既定' };
export const DefaultMobile: Story = { name: 'スマホ', globals: mobile };
export const Shared: Story = {
  name: '共有中のテンプレートあり',
  args: {
    templates: templates.map((template, index) => ({
      ...template,
      shareId: index === 0 ? 'K7M2QX9R4TBN' : null,
    })),
  },
};
export const Empty: Story = {
  name: '自分のテンプレートなし',
  args: { templates: [], currentId: undefined },
};
export const LimitReached: Story = {
  name: '上限に達した',
  args: {
    templates: fullTemplates,
    currentId: undefined,
  },
};
